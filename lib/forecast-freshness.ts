export function forecastFreshness(issuedAt: string | null, now: number) {
  const issued = typeof issuedAt === "string" && /(?:Z|[+-]\d\d:\d\d)$/.test(issuedAt)
    ? Date.parse(issuedAt) : NaN;
  const ageHours = (now - issued) / 3600000;
  if (!Number.isFinite(ageHours) || ageHours < 0) return {status:"INVALID" as const, ageHours:null};
  return {status:ageHours <= 24 ? "RECENT" as const : "STALE" as const, ageHours};
}

export function capturedForecastFreshness(issuedAt: string | null, capturedAt: string | null, now: number) {
  const issue = forecastFreshness(issuedAt, now);
  const capture = forecastFreshness(capturedAt, now);
  if (issue.status === "INVALID" || capture.status === "INVALID"
    || Date.parse(capturedAt!) < Date.parse(issuedAt!)) {
    return {status:"INVALID" as const, ageHours:issue.ageHours};
  }
  return {status:issue.status === "RECENT" && capture.status === "RECENT" ? "RECENT" as const : "STALE" as const,
    ageHours:issue.ageHours};
}
