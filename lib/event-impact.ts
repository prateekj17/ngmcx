export const eventKinds = ["weather", "storage", "us_gas", "usd_inr", "expiry", "rollover", "supply_disruption"] as const;
export type EventKind = typeof eventKinds[number];

export type MarketEvent = {
  id: string;
  kind: EventKind;
  availableAt: string | null;
  source: string;
  contract: string;
};

export type MarketMark = {
  contract: string;
  at: string;
  availableAt: string;
  price: number;
};

function instant(value: string | null) {
  return value && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
}

/** Descriptive event response. Window lengths are fixed before reading outcomes. */
export function measureEventImpact(
  event: MarketEvent, marks: readonly MarketMark[], cutoff: string, windowMinutes: number,
) {
  const center = instant(event.availableAt);
  const endOfStudy = instant(cutoff);
  const window = windowMinutes * 60000;
  const context = {event, windowMinutes, cutoff};
  if (!Number.isFinite(center) || !Number.isFinite(endOfStudy) || !event.source.trim()
    || !event.contract.trim() || !Number.isFinite(window) || window <= 0) {
    return {...context, status: "UNVERIFIED_INPUT", returnPct: null};
  }
  if (center + window > endOfStudy) return {...context, status: "WINDOW_INCOMPLETE", returnPct: null};

  const prices = new Map<number, MarketMark>();
  for (const mark of marks) {
    if (mark.contract !== event.contract) continue;
    const at = instant(mark.at);
    const available = instant(mark.availableAt);
    if (!Number.isFinite(at) || !Number.isFinite(available) || Math.abs(at - center) > window
      || at === center || available < at || available > endOfStudy || !Number.isFinite(mark.price)
      || mark.price <= 0 || (at < center && available >= center)) continue;
    const previous = prices.get(at);
    if (previous && previous.price !== mark.price) {
      return {...context, status: "CONFLICTING_MARKS", returnPct: null};
    }
    prices.set(at, mark);
  }

  const times = [...prices.keys()].sort((a, b) => a - b);
  const before = prices.get(times.filter(t => t < center).at(-1) ?? NaN);
  const after = prices.get(times.find(t => t > center) ?? NaN);
  if (!before || !after) return {...context, status: "MISSING_WINDOW_MARK", returnPct: null};
  return {...context, status: "OBSERVED_ASSOCIATION", before, after,
    returnPct: 100 * (after.price / before.price - 1)};
}

export const impactWindows = [5, 15, 30, 60] as const;

/** Measure to each post-event horizon with a fixed one-minute sampling tolerance. */
export function measureEventHorizons(event: MarketEvent, marks: readonly MarketMark[], cutoff: string,
  related: readonly MarketEvent[]) {
  const center = instant(event.availableAt);
  const minute = 60000;
  const sameContract = marks.filter(mark => mark.contract === event.contract);
  return impactWindows.map(windowMinutes => {
    const target = center + windowMinutes * minute;
    const eligible = sameContract.filter(mark => {
      const at = instant(mark.at);
      const available = instant(mark.availableAt);
      if (!Number.isFinite(at) || !Number.isFinite(available) || available < at
        || !Number.isFinite(mark.price) || mark.price<=0) return false;
      return (at >= center - minute && at < center && available < center)
        || (at >= target - minute && at <= target && available <= target);
    });
    const lastPostEvent = eligible.reduce((latest,mark)=>{
      const at=instant(mark.at);
      return at>center?Math.max(latest,at):latest;
    },-Infinity);
    const result = measureEventImpact(event,
      eligible.filter(mark=>instant(mark.at)<center || instant(mark.at)===lastPostEvent),cutoff,windowMinutes);
    const overlappingEventIds = related.filter(other=>other.id!==event.id
      && other.contract===event.contract && instant(other.availableAt)>=center-minute
      && instant(other.availableAt)<=target).map(other=>other.id);
    return {...result, overlappingEventIds};
  });
}
