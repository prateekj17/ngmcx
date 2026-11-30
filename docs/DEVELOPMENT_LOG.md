# FALCON NG — Master Development Log

## Operating standard
Evidence before claims. Distinguish coded, committed, deployed, tested and verified. No invented data, consensus, performance or trade signals. No secrets in logs. Research only until independent validation. NO TRADE — EDGE INSUFFICIENT when evidence is inadequate.

## 2026-11-30 — Baseline (retrospective from project discussion)
- G02: isolated execution diagnostic, branch `falcon-g02-audit`, commit `04cfcaccaf353687087d9235c4bfc134e5e85a71`. User-reported API test: 9 cross-period exclusions, 220 expiry-related exclusions, 1 missing exit. Counters are strategy/horizon events, not unique trades. All 20 tested configurations failed consistent profitability across development, validation and examined 2026 periods. Unresolved-trade bias, roll, publication timestamps, margin and session calendar remain open.
- G03: calendar API and market-events UI, branch `falcon-g03-calendar`, commits `2484b53425c4260db5da575d71b8bd8c8f239dd9` and `12c7b680bd7255ad5136641cfd9cc64dd4cf7170`. User-tested foundation. Nominal forecast initialization times are not actual release times; official expiry/release schedules pending.
- G04: weather vintage capture and intelligence UI, branch `falcon-g04-weather`, commits `1de9c53e7a378d515e1aee6f2a1eabdd45508d18`, `a7860cd44e4df6005b7bde5624712a4f5b894461`, `9c611e5294553b1ce01a87c07ebe17e868c3efb1`. User-tested API/UI. Eight NWS city samples, not national demand-weighted forecasts; freshness and comparable dates matter. Hourly external scheduler configured and manual HTTP 200 test reported; first scheduled execution not yet verified. Deployment-specific URL should be replaced with stable alias when verified.
- G05 discovery: expected `app/api/eia/route.ts` returned 404. Other files accessible. Actual EIA integration confirmed in `app/api/refresh/route.ts`: uses EIA_STORAGE_API_URL, stores first response row in scorpio_source_observations. Series, units, ordering and historical coverage require verification. No G05 implementation committed yet.

## Roadmap
G05 storage intelligence; G06 event impact research; G07 integrated dashboard; G08 multifactor research engine; G09 independent validation; G10 broker data integration. Intraday event studies require timestamped intraday data and historical forecast vintages. No live trade authorization implied.

## Log protocol
For each subsequent milestone append date, objective, branch, commit, source evidence, tests actually performed, limitations, decisions and next steps. Keep failed experiments. Never record credentials or personal account details. This retrospective baseline is not a complete independently reconstructed commit history.

## 2026-11-30 — G05A storage API
- Branch falcon-g05-storage, isolated from G04. Initial endpoint commit 887b4abc077f43f954addd232cb624271b58bfe3; existing EIA_API_KEY reuse 12f6d4324783bfac9a97416ebf0656df94820acd; safe diagnostics 97a42d6aa1da6ffff23c5f694db2d9b506411a93.
- User screenshot confirms runtime status OK, series NW2_EPG0_SWO_R48_BCF, Bcf, 400 observations. Week ending 2026-11-20: 3858; prior 3882; change -24; 52-week-offset five-year proxy 3754.8; surplus 103.2 (2.75%). Observation age 10 days. Consensus and publication time null. Earlier NOT_CONFIGURED and generic upstream error observed; exact cause of latter not established.
- Limitations: screenshot-based runtime evidence, not independent source reconciliation. Proxy is not official EIA average. No verified publication schedule, consensus, persistence or event-impact validation. Dashboard and automated storage capture pending. Research only; no trade.

## 2026-11-30 — G05B dashboard discovery and verification
Existing app/storage-intelligence/page.tsx and app/api/vault/storage-intelligence/route.ts inspected; no overwrite. User screenshots confirm archive API OK and dashboard rendering six KPIs and seasonal chart. Latest 3858 Bcf and weekly change -24 Bcf match direct API. Archive baseline 3780.8 Bcf, surplus 77.2 Bcf (2.04%), YoY -1.68%; direct proxy 3754.8 Bcf differs by 26 Bcf due to differing week selection methods. Official benchmark reconciliation pending. Existing dashboard labels require clarification. Automated archive ingestion not yet verified. No trade inference. Next: standardize methodology, verify ingestion and release schedule, improve dashboard.

## 2026-11-30 IST — G05C published benchmark and capture
- Branch `falcon-g05c-storage-reconciliation`, based on `f15aa17`. Implementation commit titled “Reconcile and archive the official EIA storage benchmark”.
- Official [WNGSR report](https://ir.eia.gov/ngs/ngs.html) and [machine feed](https://ir.eia.gov/ngs/wngsr.json) agree for week ending 2026-11-20. Published 2026-11-25 12:00 EST (22:30 IST). Inventory 3,858 Bcf, prior 3,882 Bcf, net −24 Bcf, year ago 3,937 Bcf, official five-year average 3,778 Bcf, surplus +80 Bcf (+2.1%). The recorded archive and 52-week-offset benchmarks differ from the official figure by +2.8 and −23.2 Bcf respectively. [EIA Appendix A](https://ir.eia.gov/ngs/methodology.html) documents daily interpolation.
- Added official parser and same-week reconciliation to the archive API and dashboard. Capture persists the official JSON and a SHA-256 content identity in the same transaction as weekly archive writes. Changed report payloads remain available as separate records. JSON release-date label has a midnight placeholder and supplies no verified publication time.
- Added the authenticated daily Vercel cron at 19:15 UTC (00:45 IST next day). It uses existing capture logic and reports partial failure if official capture fails. Configuration requires `CRON_SECRET`, `REFRESH_SECRET`, `EIA_API_KEY`, and an isolated Neon `DATABASE_URL` for preview testing. Committed schedule pending deployment and an independently verified first execution. Production deployment and database writes were outside this session.
