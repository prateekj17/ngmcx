# FALCON NG development and research report

30 November 2026 IST. Baseline commit `f15aa17d81dcb1df6361cbf5b96cf1d2b5a3b45b`.

**Decision — NO TRADE — EDGE INSUFFICIENT.**

| Milestone | Evidence and state |
|---|---|
| G05C | Published EIA benchmark independently verified. Official feed parser, comparison, capture and cron configuration implemented. Scheduler execution and Neon persistence remain unverified. |
| G06 | Event-window runner implemented for weather revisions, inventory, US gas, USD/INR and expiry. Fixtures verify missing data, timestamp, contract and conflicting-mark handling. Historical effect estimates require timestamped event and market data. |
| G07 | Integrated dashboard and source-state API implemented using existing weather, archive, calendar and supply routes. Local no-database behavior tested. |
| G08 | Evidence gate implemented and defaults to abstention. The dashboard carries observable factors and explicit blockers. Predictive weighting, execution qualification and independent forward validation remain open. |
| G09 | Offline daily technical replay completed using the current audited MCX CSV and the existing G02 execution logic. Historical global-factor reproduction and genuine forward validation remain open. |

## Storage reconciliation

For the week ending 20 November 2026, inventory was 3,858 Bcf and the weekly change was −24 Bcf. EIA published a five-year benchmark of 3,778 Bcf and a surplus of 80 Bcf (+2.1%). Its report was released 25 November at noon Eastern (22:30 IST). The previous archive comparator exceeded the official benchmark by 2.8 Bcf. The original 52-week-offset comparator was 23.2 Bcf below the official value. The published report and calculated archive comparison retain their own labels. [Published report](https://ir.eia.gov/ngs/ngs.html) · [Machine-readable report](https://ir.eia.gov/ngs/wngsr.json) · [EIA methodology](https://ir.eia.gov/ngs/methodology.html).

A daily cron is configured for 19:15 UTC (00:45 IST the following day). An isolated preview supports an authenticated manual endpoint test. Vercel cron scheduling requires a production deployment within a project, so scheduled execution should be checked in a separate, authorized test project with its own data store. The official-report database table preserves captured JSON, its SHA-256 and capture time. The feed's date label does not establish the publication time for retrospective event joins. [Vercel Cron Jobs](https://vercel.com/docs/cron-jobs).

## Technical replay

- Dataset `falcon_mcx_audited.csv`, SHA-256 `4ada2017fcddb5504c0375009d061eed37fff4f839e2518f0296f0560a8f609a`. 11,057 rows, 115 symbol-expiry contracts and 1,311 selected sessions from 27 October 2021 through 27 November 2026. No duplicate keys. The CSV includes source hashes. Original exchange files were outside the verification completed here.
- The replay uses the prior session's chosen contract and next-session open, with same-contract exits, one assumed lot, stop-first handling on ambiguous bars, stop gap fills at the open, and conservative target gap fills. Base cost is ₹0.40/mmBtu plus ₹100 per round trip. Stress doubles both. Brokerage schedules, spreads, margin, actual fills and exchange sessions require independent verification. Multiple horizons are competing experiments.
- The previously examined splits were retained. Fixed-rule calendar-year folds were also computed without tuning. These folds show sensitivity to the evaluation period. Genuine forward holdout and model-refit walk-forward validation remain outstanding.
- Technical rules generated 43 unresolved expiry-related strategy-horizon events. Adding the always-long comparator brought combined counts to 169 expiry exclusions, three missing exits, one missing entry and two completed cross-period exclusions. Unresolved trades were excluded from P&L, which may bias results. Closed-trade maximum drawdown omits intratrade and unresolved losses.
- No tested technical or always-long configuration was profitable in all three legacy periods. The one-session trend pullback produced ₹20,616 in development, ₹13,600 in 2025 and −₹18,934 in examined 2026. Its stressed result was negative in all three. The one-session exhaustion reversal lost ₹32,444 on only five closed trades in 2025. The always-long matched-execution comparator lost money in each period at one session. The no-trade comparator returned ₹0.
- [Complete comparison](G09_TECHNICAL_RESULTS.csv) retains all 45 legacy and 85 nonempty annual rows. P&L, drawdown and expectancy are in INR. Win rate is a fraction. The ratio of expectancy to trade P&L standard deviation is a trade-level diagnostic. Blank cells indicate unavailable metrics. An annualized Sharpe requires a defensible capital and return series. The comparison also records net P&L after removing the best closed trade.

## Quality assurance and dependencies

The prior G02 audit's original three-table Neon dataset was unavailable. The extracted implementation matched the complete legacy response projection using all 11,057 real MCX rows and synthetic US gas/FX fixtures solely for code-parity testing. Historical NYMEX/FX profitability was neither recomputed with those fixtures nor inferred from Henry Hub spot. The available EIA price archive does not substitute for contract-specific timestamped NYMEX or point-in-time FX.

Next verify capture in an isolated environment, obtain timestamped MCX and NYMEX contract data, original EIA release and consensus vintages, FX publication vintages, demand-weighted weather forecast revisions and official expiry/session calendars. Predeclare event windows and account for other events that overlap. Revisit unresolved exits with verified rolls, liquidity, costs and margin before testing factor contributions, regime performance and genuine untouched forward outcomes. Daily bars alone leave intraday strategies unqualified. The historical replay also leaves swing and positional strategies unqualified.

## Reproduce

```sh
python3 scripts/audit-g02-input.py /path/to/falcon_mcx_audited.csv > /tmp/falcon-input.json
npx tsc --strict --skipLibCheck --esModuleInterop --target ES2022 --module commonjs \
  --outDir /tmp/falcon-offline lib/g02-research.ts scripts/run-g02-technical.ts
node /tmp/falcon-offline/scripts/run-g02-technical.js /tmp/falcon-input.json
```

The G06 CLI consumes JSON with `events`, `marks`, an ISO timestamp `cutoff`, and `windowMinutes`. Each event needs an ID, kind, source, contract and verified `availableAt`. Each mark needs the same contract identifier, the observation time `at`, the time it was available and its positive price. The CLI reports the closest eligible marks on either side within the fixed window. A result is a descriptive association. Timestamped historical inputs and overlapping event controls are still required for stronger conclusions.

Local acceptance checks passed on the optimized build. The intelligence page and API returned HTTP 200, the API emitted the required decision without database credentials, and the cron and G02 endpoints returned HTTP 401 for unauthenticated calls. Storage writes, Vercel cron execution and the production application's runtime state remain unverified.
