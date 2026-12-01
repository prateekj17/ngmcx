import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { fetchEiaReport } from "@/lib/eia-storage-report";
import { researchDecision, type Factor } from "@/lib/research-decision";
import { GET as weather } from "../weather/intelligence/route";
import { GET as calendar } from "../calendar/route";
import { GET as fundamentals } from "../vault/fundamentals/route";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function marketFactors(now: number): Promise<Factor[]> {
  const labels = [["DHHNGSP", "Henry Hub spot"], ["DEXINUS", "USD/INR reference"]] as const;
  try {
    const sql = getDb();
    const rows = await sql`SELECT DISTINCT ON (series, observation_day)
      series, observation_day::text AS day, value::float8 AS value, retrieved_at
      FROM falcon_global_observations WHERE observation_day >= CURRENT_DATE - 14
      ORDER BY series, observation_day DESC, retrieved_at DESC`;
    return labels.map(([series, label]) => {
      const [latest, prior] = rows.filter(row => row.series === series);
      if (!latest || !Number.isFinite(latest.value)) return {label, status:"UNAVAILABLE", asOf:null, detail:"Daily reference archive"};
      const change = prior?.value > 0 ? 100 * (latest.value / prior.value - 1) : null;
      const age = (now - Date.parse(latest.day)) / 86400000;
      const status = age < 0 ? "INVALID" : age > 4 ? "STALE" : "DAILY_REFERENCE";
      return {label, status, asOf:latest.day,
        detail:`${latest.value} · ${change===null ? "Change unavailable" : change.toFixed(2)+"% vs "+prior.day}`};
    });
  } catch {
    return labels.map(([,label])=>({label,status:"UNAVAILABLE",asOf:null,detail:"Daily reference archive"}));
  }
}

export async function GET() {
  const now = Date.now();
  const [storage, weatherData, calendarData, supply, market] = await Promise.all([
    fetchEiaReport().then(x => x.report).catch(() => null),
    weather().then(r => r.json()).catch(() => null),
    calendar().then(r => r.json()).catch(() => null),
    fundamentals().then(r => r.json()).catch(() => null),
    marketFactors(now),
  ]);
  const comparable = (weatherData?.results ?? []).filter((city: {days: {hddDelta: number|null}[]}) =>
    city.days.some(day => day.hddDelta !== null));
  // Capture recency alone does not prove that the underlying NWS forecast is fresh.
  // Both the original issuance and retrieval times must be valid and recent.
  const recent = comparable.filter((city: {capturedAt:string;issuedAt:string}) => {
    const captureAge = now - Date.parse(city.capturedAt);
    const issueAge = now - Date.parse(city.issuedAt);
    const issueToCapture = Date.parse(city.capturedAt) - Date.parse(city.issuedAt);
    return Number.isFinite(captureAge) && Number.isFinite(issueAge) && Number.isFinite(issueToCapture)
      && captureAge >= 0 && captureAge <= 24*3600000
      && issueAge >= 0 && issueAge <= 24*3600000
      && issueToCapture >= 0;
  });
  const expiry = calendarData?.mcx?.contracts?.[0]?.expiry ?? null;
  const storageAge = storage ? (now-Date.parse(storage.period))/86400000 : null;
  const reports: Factor[] = [
    {label:"US weather revisions", status:recent.length?"CITY_SAMPLE":comparable.length?"STALE":"UNAVAILABLE",
     detail:`${recent.length} recent city forecast issuances and captures with matched dates. Demand weighting unavailable.`, asOf:null},
    {label:"EIA storage",status:storageAge===null?"UNAVAILABLE":storageAge<0?"INVALID":storageAge>14?"STALE":"PUBLISHED_WEEKLY",
     detail:storage?`${storage.inventoryBcf} Bcf · ${storage.netChangeBcf} Bcf weekly · ${storage.surplusBcf} Bcf vs published five-year average`:"Official release unavailable",
     asOf:storage?.period??null},
    ...market,
    {label:"MCX contract expiry",status:expiry?"ARCHIVE_INVENTORY":"UNAVAILABLE",detail:"Exchange expiry and session verification pending",asOf:expiry},
    {label:"EIA supply and demand",status:supply?.status==="OK"?"MONTHLY_ARCHIVE":"UNAVAILABLE",
     detail:"Production, consumption, power and LNG archive coverage",asOf:null},
    {label:"NYMEX futures",status:"QUALIFICATION_PENDING",detail:"Contract-level publication and rollover evidence pending",asOf:null},
  ];
  return NextResponse.json({asOf:new Date(now).toISOString(), ...researchDecision(reports)}, {headers:{"Cache-Control":"no-store"}});
}
