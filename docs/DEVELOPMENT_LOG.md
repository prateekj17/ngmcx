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
