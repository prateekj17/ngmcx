import { NextResponse } from "next/server";
import { capturedForecastFreshness } from "@/lib/forecast-freshness";
import { getDb } from "@/lib/db";
import { fetchEiaReport } from "@/lib/eia-storage-report";
import { researchDecision, type Factor } from "@/lib/research-decision";
import { GET as weather } from "../weather/intelligence/route";
import { GET as calendar } from "../calendar/route";
import { GET as fundamentals } from "../vault/fundamentals/route";
import { GET as cot } from "../vault/cot/route";
import { GET as health } from "../vault/health/route";
import { GET as publicSupply } from "../eia/supply-demand/route";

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

async function supplyFactors():Promise<Factor[]> {
  try {
    const r=await publicSupply(new Request("http://localhost/api/eia/supply-demand"));
    const data=await r.json();
    const series: {label:string;status:string;latest?:{period:string;bcfPerDay:number};yoyPct:number|null}[]=data.series??[];
    return series.map(metric=>({
      label:metric.label,status:metric.status==="OK"?"MONTHLY_PUBLISHED":"UNAVAILABLE",
      asOf:metric.latest?.period??null,
      detail:metric.latest?`${metric.latest.bcfPerDay.toFixed(2)} Bcf/day${typeof metric.yoyPct==="number"?` · ${metric.yoyPct.toFixed(1)}% year over year`:""}. Release vintage unverified.`:"Published table unavailable",
    }));
  } catch {return [];}
}

export async function GET() {
  const now = Date.now();
  const [storage, weatherData, calendarData, supply, market, positioning, dbHealth, supplyDetails] = await Promise.all([
    fetchEiaReport().then(x => x.report).catch(() => null),
    weather().then(r => r.json()).catch(() => null),
    calendar().then(r => r.json()).catch(() => null),
    fundamentals().then(r => r.json()).catch(() => null),
    marketFactors(now),
    cot().then(r=>r.json()).catch(()=>null),
    health().then(r=>r.json()).catch(()=>null),
    supplyFactors(),
  ]);
  const cities: {issuedAt:string;capturedAt:string;days:{hddDelta:number|null}[]}[] = weatherData?.results ?? [];
  const comparable = cities.filter(city =>
    city.days.some(day => day.hddDelta !== null));
  const recent = comparable.filter(city => capturedForecastFreshness(city.issuedAt,city.capturedAt,now).status==="RECENT");
  const stale = comparable.filter(city => capturedForecastFreshness(city.issuedAt,city.capturedAt,now).status==="STALE");
  const issue = recent.map(city=>city.issuedAt).sort((a,b)=>Date.parse(b)-Date.parse(a))[0] ?? null;
  const expiry = calendarData?.mcx?.contracts?.[0]?.expiry ?? null;
  const storageAge = storage ? (now-Date.parse(storage.period))/86400000 : null;
  const reports: Factor[] = [
    {label:"US weather revisions", status:recent.length?"CITY_SAMPLE":stale.length?"STALE":comparable.length?"INVALID":"UNAVAILABLE",
     detail:`${recent.length} city forecasts issued and captured in the past 24 hours with matched dates. Demand weighting unavailable.`, asOf:issue},
    {label:"EIA storage",status:storageAge===null?"UNAVAILABLE":storageAge<0?"INVALID":storageAge>14?"STALE":"PUBLISHED_WEEKLY",
     detail:storage?`${storage.inventoryBcf} Bcf · ${storage.netChangeBcf} Bcf weekly · ${storage.surplusBcf} Bcf vs published five-year average`:"Official release unavailable",
     asOf:storage?.period??null},
    ...market,
    {label:"MCX contract expiry",status:expiry?"ARCHIVE_INVENTORY":"UNAVAILABLE",detail:"Exchange expiry and session verification pending",asOf:expiry},
    {label:"EIA supply and demand",status:supply?.status==="OK"?"MONTHLY_ARCHIVE":"UNAVAILABLE",
     detail:"Production, consumption, power and LNG archive coverage",asOf:null},
    ...supplyDetails,
    {label:"CFTC managed money positioning",status:positioning?.status==="OK"?"POSITION_DATE_ONLY":positioning?.status??"UNAVAILABLE",
     detail:positioning?.status==="OK"?`${positioning.managed_money_net} net lots · release vintage unverified`:"Positioning archive unavailable",
     asOf:positioning?.status==="OK"?positioning.latest??null:null},
    {label:"NYMEX futures",status:"QUALIFICATION_PENDING",detail:"Contract-level publication and rollover evidence pending",asOf:null},
  ];
  return NextResponse.json({asOf:new Date(now).toISOString(), ...researchDecision(reports),
    databaseStatus:dbHealth?.status??"UNAVAILABLE",
    factorAgreement:"UNQUALIFIED",
    calendarStatus:calendarData?.mcx?.status??"UNAVAILABLE",
    contracts:calendarData?.mcx?.contracts??[],
    upcoming:(calendarData?.events??[]).filter((event:{status:string})=>event.status==="OFFICIAL_SCHEDULE"),
  }, {headers:{"Cache-Control":"no-store"}});
}
