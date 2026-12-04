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

## 2026-11-30 IST — G06–G09 research implementation and replay
- Branch `falcon-g06-g09-research`, based on published G05C commit `b6bf328a58d81d76dc41e4f31176f3836aa42c32`. Research commit titled “Add event impact, integrated intelligence and reproducible technical replay”.
- G06 added `lib/event-impact.ts` and the offline study CLI. G07 and G08 added `/intelligence` and `/api/intelligence` with per-source coverage and an evidence gate. Legacy manual journal remains a hypothesis journal. G09 extracted the shared G02 runner and added offline CSV audit and replay, annual folds, benchmark, winner concentration and trade-level risk diagnostics.
- Offline input comprised 11,057 audited MCX bars across 115 symbol-expiry contracts. Technical-only legacy replay matched the prior selected-session count of 1,311. The original G02 global dataset was unavailable. With the audited rows and synthetic reference fixtures, legacy route response fields exactly matched the extracted runner. Historical profitability came only from the real audited technical input. No entry rule passed all examined periods. All configurations are retained in the [comparison](G09_TECHNICAL_RESULTS.csv).
- Tests passed for 16 Node test-runner entries including storage/event integrity, and seven Python unit tests. A local optimized application build passed. Official EIA JSON was retrieved and parsed independently. [Session report](FALCON_DEVELOPMENT_REPORT.md) records assumptions, limitations and the independent data required for forward validation. Direct git transport was read-only in this session. GitHub publication used the authenticated connector.
- Final optimized build smoke test returned HTTP 200 for the intelligence page/API and HTTP 401 for unauthenticated cron/G02 calls. The home page and intelligence API displayed the required no-trade decision. No authenticated database smoke test or scheduler run was performed.

## 2026-11-30 IST — G09 execution exception audit
- Branch `falcon-g09-expiry-audit`, based on published research commit `a456b8d65ae267fb66d619001387d9e713a007c3`. Commit titled “Trace unresolved G09 executions to contract and session”.
- The offline replay records strategy, horizon, contract, signal day, planned entry, expected session and next available record for every unresolved execution. [Exception ledger](G09_EXECUTION_EXCEPTIONS.csv).
- Replayed all 11,057 audited observations and matched every previous replay field exactly after removing the new ledger. Ledger count matches the unresolved total. Of 173 exceptions, 169 are expiry-boundary exits spanning 54 distinct symbol-expiry contracts (43 technical events and 126 baseline events). Three exits and one entry lack the expected same-contract bar. Sessions are inferred from the archive, so the four missing bars require a source-level check. No forced expiry fills or synthetic P&L were introduced.

## 2026-12-01 IST — Cycle 2 corrective research and integrity
- Development branch `falcon-cycle2-integrity` off `d145989fd99c72909b57008546ccc7dd21364d0c`. Implementation commit titled “Audit expiry sensitivity and harden research data integrity”.
- Byte-identical technical replay independently reproduced. Four missing observations map to one standard December contract/day. Reviewed the targeted Mini source and independently found conflicting secondary close values. No bar inserted.
- Added pre-expiry sensitivity and entry-cohort accounting, 5/15/30/60-minute event harness, issue-time weather freshness, storage duplicate-write suppression and vintage union, EIA event display and dashboard archive coverage.
- Executed 2/4/7-day scenarios and public-reference replay. Retained negative comparisons. Ran 17 Node entries, seven Python tests, optimized build, local smoke and embedded PostgreSQL route checks. Scheduler receipts in Vercel/Neon remain unverified. See [report](CYCLE2_DEVELOPMENT_REPORT.md), [data inventory](CYCLE2_DATA_INVENTORY.md) and [results](CYCLE2_REPLAY_RESULTS.csv).

## 2026-12-01 IST — Cycle 3 source reconciliation and forward protocol
- Branch `falcon-cycle3-audit` combines `a5353c3` and `0dee1ff`. Integration commit titled “Reconcile official MCX archive and qualify Cycle 3 research evidence”.
- Independently verified all 200 Cycle 2 performance rows. Recovered the 27 November official MCX CSV, applied a hash-pinned 11-row repair with one archive match, and resolved the four missing-bar exceptions. Preserved dataset-end and expiry exclusions. Both products' 2026 launch calendar dates match the archive.
- Added sourced exposure ledger, fixed hypotheses and forward protocol, archive-only stale weather behavior, EIA reconciliation and public monthly fallback, dashboard research status, coverage audit and corrected replay outputs. Actual research did not qualify any rules. No historical MTM/roll fill claims were made.
- Audited held forecast ZIPs before further historical acquisition and validated downloads for CFTC and public EIA. Ran local automated tests, optimized build, API smoke, PostgreSQL capture checks and dependency audit. Remote Neon, live scheduler receipts, historical roll prices and margins remain outstanding. See [Cycle 3 report](CYCLE3_DEVELOPMENT_REPORT.md).

## 2026-12-01 IST — Cycle 4 readiness
- Branch `falcon-cycle4-readiness` started at `ddb89db`. Commit titled “Patch framework and integrate funded research qualification”.
- Pinned the patched Next/PostCSS dependency tree and compatible React. npm audit reported zero findings. TypeScript, optimized build, 19 Node test entries, seven Python tests and local route/security checks passed.
- Connected fixed signals to the funded exposure ledger with independent source manifests. Added prospective and independent factor tools, publication/revision guards, CFTC and supply-demand cards and a restricted read-only storage inventory.
- Independently regenerated all 452 committed historical result rows. Recorded five-session momentum deterioration by season, volatility and side without retuning. No strategy qualified.
- Embedded PostgreSQL checks exercised storage authorization, duplicate capture and revision/reversion. Audit scope stopped short of live Neon and Vercel scheduler verification. The execution, margin and availability gaps remain explicit. [Cycle 4 report](CYCLE4_DEVELOPMENT_REPORT.md).

## 2026-12-01 IST — Cycle 5 Research Edition candidate
- Branch `falcon-cycle5-research-rc` based on `13058b7`. Commit titled “Prepare Research Edition and enforce deterministic paper execution”.
- Added hash-bound forward replay with fixed costs and sizing, signal dispositions, deterministic barrier/horizon/expiry exits and shared base/stress evidence. Preserved legacy research outputs. All 452 committed rows reproduced at table precision.
- Verified official 2026 MCX contract specification and selected day/night holiday entries. Retrieved official MCXCCL SPAN snapshot and indexed 12 risk references. No claimed historical margin or rollover fill.
- Added Research Edition page, CI configuration, adversarial tests and authorization smoke. Local optimized build, clean security audit, loopback and fixture checks passed. Hosted CI, live scheduler receipts, actual Neon capacity and independent forward evidence remain outstanding. [Cycle 5 report](CYCLE5_DEVELOPMENT_REPORT.md).

## 2026-12-01 IST — Bidirectional futures research supplement
- Branch `falcon-bidirectional-research` based on `3349397`. Registered separate bearish hypotheses before replay. The Cycle 5 UAT branch and frozen forward protocol stay unchanged.
- Source-audited strategy directions and reproduced 452 historical rows. Exported independent side-only and combined portfolios, side decompositions, regime breakdowns, Standard/Mini runs, and an always-short comparator. All 191 combined P&L/count decompositions reconcile.
- Both sides of five-session momentum were negative in examined 2026. Resistance rejection remained positive after stress in the mixed three periods on a total of 24 closed trades. Mini-only results were mixed. The full tables retain unsuccessful cases. Bearish fundamentals lacked verified matched publication vintages.
- Added separate qualification cards and tested short-side barriers, gaps, margins, sizing and costs. No direction qualified. See [bidirectional report](BIDIRECTIONAL_DEVELOPMENT_REPORT.md).

## 2026-12-01 IST — V1 Intelligence Terminal
- Branch `falcon-v1-intelligence-terminal` based on `6427e4b`. Moved the legacy manual dashboard to `/manual-workspace` and promoted a new terminal root with responsive sidebar, contract selection, OHLC/volume, SMA 20, linked research, separate directional qualification and source freshness.
- Built the dated chart snapshot from the existing audited and reconciled MCX files. Integrated source status through the existing intelligence API. No strategy, data ingestion, authentication, production change or trading qualification.
- See [V1 integration report](V1_TERMINAL_INTEGRATION.md) for UAT checks, archive provenance, test outcomes and rollback.

## 2026-12-01 IST — V1.1 Terminal Integration and UAT corrections
- Branch `falcon-v1-1-terminal-integration` based on `3416729`. Commit titled “Persist terminal navigation and integrate V1.1 research workflows”.
- App shell now provides four persistent navigation groups across 16 modules. Integrated date-aligned contract curves/spreads, committed directional metrics and filters, a research-only risk calculator, journal workspace and CFTC route. Preserved earlier intelligence and manual routes.
- Added an opt-in, read-only validated MCX archive path and snapshot validation. The disabled endpoint returned 503 and the snapshot regenerated identically. Database success and source unavailability were checked with browser fixtures.
- TypeScript, production build, 22 Node test entries, seven Python tests, local authorization checks and desktop/mobile Chromium QA passed. Regenerated 452 committed historical results. Hosted operations and original audit-ID mapping remain outstanding. See [V1.1 UAT report](V1_1_UAT_INTEGRATION.md).

## 2026-12-02 IST — Mission Take Flight
- Management provisionally accepted Phase 1–4 and practitioner deliverables and closed broad pre-launch discovery. Frozen findings, reproduction artifacts, negative evidence and prospective protocols are preserved.
- Registered S01–S06 as deferred research candidates. Quantitative Research moves to implementation support, source qualification, numerical QA and UAT. See [closure and acceptance record](MISSION_TAKE_FLIGHT.md).
- Owner-only V2.0 target is 6 December 2026 IST, pending authorized API ingestion, connected staging evidence and release acceptance. No trading recommendations or automated execution are authorized.

## 2026-12-02 IST — FRR-01 isolated readiness candidate

- Continued from Take Flight closure 0dd9b0a. Kept previous release branches and frozen studies intact.
- Integrated the completed daily adapter, dedicated archive ledger, owner gate, Flight view and EWMA research context. Preserved the standalone Upstox intraday pilot and Quant references with tests.
- Exercised the local synthetic path and regression checks. Authorized hosted and Upstox verification remain gated. See [FRR-01 traceability, blockers and rollback](FRR_01.md).

## 2026-12-02 IST — FRR-02 corrective integration

- Continued from FRR-01 82fe0be. Reproduced seven independent failures before edits and passed all 31 fixture checks after fixes to sizing, IST clock validation, revision ordering, international defaults and numerical input validation.
- Reused the completed Upstox pilot and added a separate owner-only intraday reader with source/health provenance and complete-window 5m projection. Added manual position exposure and a synthetic immutable forecast/outcome ledger.
- Existing history and prospective protocols preserved. Live Upstox, hosted owner/DB acceptance, scanner replay and production remain gated. See [FRR-02 defect register and handoff](FRR_02.md).

## 2026-12-03 IST — FRR-03 journal integration

- Branched from the frozen FRR-02 candidate and reproduced the four independent D01 failures on that parent.
- Wired the owner-only reader to the delivered frr02.1 journal, preserved independent clocks and revision provenance, and exposed explicit exclusions in the terminal. Kept the Windows collectors, frozen research and daily pipeline outside the change.
- Recorded the [producer contract, defect register, reproduction and rollback](FRR_03.md). FRR-03 remains an isolated candidate for independent Quant and Data Engineering review.

## 2026-12-03 IST — FRR-04 interface hardening

- Branched from the independently accepted FRR-03 pin and reproduced DE-INT-001, DE-INT-002 and DE-INT-003. Preserved D01's accepted scope and the archived evidence.
- Added a source-bound snapshot interface proposal, exact decimal and volume handling, and millisecond eligibility for minute-aligned reviewed sessions. The existing Windows collector, its database and the supplier minute schema remained outside the change.
- Documented the [frr04.1 interface, defects, verification, migration and rollback](FRR_04.md). Product Engineering returns this candidate for Data Engineering agreement and independent Quant acceptance.

## 2026-12-04 IST — PE-SPRINT-003 integrated research preview

- Added the owner-only Integrated Research Terminal on the accepted PE-SPRINT-002A baseline.
- Preserved synthetic contract isolation, point-in-time fixture intake, Guardian's null action and the existing paper journal. See the [architecture, interfaces and traceability](PE_SPRINT_003_ARCHITECTURE.md).
- QRI-005A independent acceptance, authoritative founder traceability and genuine operational gates remain pending.

## 2026-12-04 IST — PE-SPRINT-003 status reconciliation

- Froze the independently reviewed synthetic Product baseline at `92dd6585e52cb1d745894fc0290ead38b48035b3`.
- The header and Lab now reflect QRI-005A v0.1.1-review acceptance for tested synthetic corrections. Scientific qualification, genuine-data enrollment and predictive activation remain pending.
- Added the provisional eleven-item Product capability crosswalk. Authoritative FDR v1.1 and the joint PE/DE/QR contract remain release dependencies.

## 2026-12-04 IST — PE Integrated Development Sprint 001

- Branched from the published Sprint 003 status revision. Expanded the integrated terminal with contract-specific multi-timeframe candles, inspected OHLC/volume, independent OI and depth receipts, and navigation to Radar, Guardian, Paper Navigator and Strategy Lab.
- Added a runtime isolation profile that allows only the synthetic desk and local research views after owner authentication. Preserved the existing Dashboard and working legacy modules in the normal application profile.
- Kept qualified freshness unavailable, retained the read-only fixture ledger and left numeric risk rules and actionable outputs gated. The local-data checklist records the remaining DE, PE and QR integration steps.

## 2026-12-04 IST — PE Integrated Sprint 002

- Branched from Integration Sprint 001 `b2a28164a374323414d6b51762d71cf06fc09665`. Preserved its fixture desk at the Sprint 001 route.
- Introduced the owner-authenticated DE v0.1.0 interface. The local profile invokes the verified Python bridge, and Vercel uses a recording generated by the same adapter with identical bounded requests. Both expose their transport explicitly.
- Added exact contract cursor scopes, atomic incremental replay, provenance and field status displays, sparse native candles, and manual partial exits, protection notes and residual closure.
- Recorded QR Sprint 001 normalized lifecycle evidence in Strategy Lab. Retained the gates on aggregation, shared expiry semantics, scientific qualification and action.
