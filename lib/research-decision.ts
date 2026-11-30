export const NO_TRADE = "NO TRADE — EDGE INSUFFICIENT";
export type Factor = {
  label: string;
  status: string;
  detail: string;
  asOf: string | null;
};

export function researchDecision(factors: readonly Factor[]) {
  return {
    decision: NO_TRADE,
    researchOnly: true,
    factors,
    blockers: [
      ...factors.filter(factor => factor.status !== "POINT_IN_TIME_VERIFIED")
        .map(factor => factor.label + " · " + factor.status),
      "No approved forward validation, execution or margin evidence",
    ],
  };
}
