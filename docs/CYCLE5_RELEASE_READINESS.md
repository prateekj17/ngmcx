# FALCON NG V1 Research Edition release candidate

1 December 2026 IST · Branch `falcon-cycle5-research-rc` · Baseline `13058b7914014e52a11088d25cb0bc477fb98590`

**NO TRADE — EDGE INSUFFICIENT**

## Release checklist

| Gate | Evidence | Status |
|---|---|---|
| Research-only interface, links to market, contract, weather, storage, supply-demand, positioning, and health | Optimized local dashboard routes and release page | Local pass |
| Deterministic paper execution and adversarial regressions | Fixed one-lot calendar-driven replay and loss-preserving tests | Local pass |
| Historical result preservation | 200 Cycle 2, 180 reconciled Cycle 3 and 72 Cycle 3 hypothesis rows matched | Local pass |
| Security, authorization and production build | Locked dependency audit, regression tests and optimized loopback smoke | Local pass |
| Hosted CI | Read-only workflow for PRs and controlled manual use | Configured, hosted execution unverified |
| Stable authorized hosted URL and operator UAT | Actual isolated project binding required | Pending |
| Live weather and storage scheduler, Neon coverage and relation sizing | Actual job receipts and database authorization required | Pending |
| Forward paper evidence and independent source review | Prospective sample and authorized evidence acquisition required | Pending |

**Release disposition:** Publish the code as a Research Edition candidate on the isolated branch. Hosted sign-off requires the pending operational gates. Trading qualification requires a separate review with completed forward evidence.

## Operator UAT and authorization

1. Identify an existing non-production Vercel project or isolated preview and a non-production Neon branch. Confirm the intended deployment SHA, stable URL and isolation before connecting the database. Use platform environment variables and access controls for secrets. Do not send keys or connection strings in chat.
2. Using authorized access, open `/research-edition`, `/intelligence`, `/market-events`, `/vault`, `/weather-intelligence`, `/storage-intelligence` and `/lab`. Confirm the no-trade decision, dates and sources for available observations, archive-only stale weather, and an explicit unresolved research status. Missing data should remain explicitly unavailable.
3. Inventory enabled jobs and owners in Vercel Cron, GitHub Actions and any external weather scheduler. Record method, exact target URL, timezone, cadence, last successful receipt and associated Neon branch. Resolve conflicting targets before activating any job.
4. Capture a read-only baseline from the protected `GET /api/vault/audit`. Record relation and index bytes, estimated rows and missing relations. Confirm the state via the existing vault coverage endpoint as permitted. Verify that ordinary unauthorized requests cannot retrieve protected data or trigger writes.
5. In the isolated environment, confirm a real scheduled storage receipt and an independently scheduled weather receipt. Compare run timestamps to persisted observations and use unchanged upstream evidence for a retry. Verify zero repeat inserts, correct revision handling, and stale weather remaining eligible for archive only. Repeat read-only size and coverage checks and retain both receipt sets. Verify the stable alias again after a preview redeploy.
6. Capture UAT sign-off and release approval separately. No public deployment promotion is implied by these checks.

## Known issues

- A single official SPAN risk snapshot supplies reference parameters. It does not supply historical clearing margin, broker add-ons or executable roll prices.
- The annual MCX holiday table distinguishes morning and evening closure. A verified history combining holiday sessions, expiry amendments, trading hours and active instrument membership is still needed for each paper window.
- Publication-tagged forecast and factor vintages are incomplete. The NOAA historical sample is a city archive. National weighting and historical factor attribution remain unqualified.
- Fulfilled local tests use fixtures or acquired public evidence. Real Neon utilization, remote duplicate behavior and scheduler receipts remain pending.
- This daily-bar execution model cannot observe intrabar sequencing or actual stop execution. The frozen model uses stop-first ordering when both barriers are touched. Modeled P&L cannot establish real execution quality.

## Rollback

Record the current isolated deployment SHA and alias before promotion. If a UAT gate fails, revert the preview alias to the last known good isolated build and verify the target SHA and no-trade decision. If the rollback affects job routing, restore only the previously approved targets and pause any duplicate jobs in the affected isolated project. Preserve audit logs and records. Cycle 5 introduces no production migration requiring database rollback. Roll back code with an ordinary revert on the isolated branch if needed. Do not force-push, delete historical data or move production aliases.
