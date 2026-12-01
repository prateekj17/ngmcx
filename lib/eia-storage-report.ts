export const EIA_REPORT_URL = "https://ir.eia.gov/ngs/wngsr.json";

function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function parseEiaReport(raw: string) {
  const report = JSON.parse(raw.replace(/^\uFEFF/, ""));
  const period = report.current_week;
  const total = Array.isArray(report.series)
    ? report.series.filter((series: {series_id?: string}) => series.series_id === "png.nw2_epg0_swo_r48_bcf.w")
    : [];
  if (total.length !== 1 || total[0].unitsshort !== "bcf" || !validDate(period)) {
    throw new Error("Invalid EIA release identity");
  }

  const series = total[0];
  const observations = series.data;
  const previousPeriod = report.week_ago;
  const yearAgoPeriod = report.year_ago;
  if (!validDate(previousPeriod) || !validDate(yearAgoPeriod)
    || Date.parse(period) - Date.parse(previousPeriod) !== 7 * 86400000
    || !Array.isArray(observations)) throw new Error("Invalid EIA release dates");

  function valueOn(day: string): number {
    const matches = observations.filter((row: unknown) => Array.isArray(row) && row[0] === day);
    const value = matches[0]?.[1];
    if (matches.length !== 1 || !Number.isFinite(value) || value < 0) {
      throw new Error("Invalid EIA inventory value");
    }
    return value;
  }

  const inventoryBcf = valueOn(period);
  const priorInventoryBcf = valueOn(previousPeriod);
  const yearAgoBcf = valueOn(yearAgoPeriod);
  const fiveYearAverageBcf = series.calculated?.["5yr-avg"];
  const netChangeBcf = series.calculated?.net_change;
  if (!Number.isFinite(fiveYearAverageBcf) || fiveYearAverageBcf <= 0
    || !Number.isFinite(netChangeBcf)) throw new Error("Invalid EIA comparisons");

  const inventoryChangeBcf = inventoryBcf - priorInventoryBcf;
  const impliedFlow = series.calculated?.implied_flow;
  const netChangeDeltaBcf = netChangeBcf - inventoryChangeBcf;
  return {
    inventoryChangeBcf, netChangeDeltaBcf,
    impliedFlowBcf: typeof impliedFlow === "number" && Number.isFinite(impliedFlow) ? impliedFlow : null,
    netChangeReconciliation: netChangeDeltaBcf === 0 ? "MATCH" : "DIFFERENCE_RETAINED",
    period, inventoryBcf, priorInventoryBcf, yearAgoBcf,
    fiveYearAverageBcf: fiveYearAverageBcf as number, netChangeBcf: netChangeBcf as number,
    surplusBcf: inventoryBcf - fiveYearAverageBcf,
    releaseDateLabel: typeof report.release_date === "string" ? report.release_date : null,
    publicationTime: null,
    source: EIA_REPORT_URL,
  };
}

export async function fetchEiaReport() {
  const response = await fetch(EIA_REPORT_URL, {cache: "no-store", signal: AbortSignal.timeout(12000)});
  if (!response.ok) throw new Error("EIA report unavailable");
  const raw = await response.text();
  return {raw, report: parseEiaReport(raw)};
}
