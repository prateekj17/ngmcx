# FRR-02 corrective integration and independent QA handoff

2 December 2026 IST · falcon-v2-frr-02 · baseline 82fe0be2a04e86353ad7aa5d0676ce52a754db84

**Disposition** — synthetic UAT and independent scientific re-review. Production acceptance and live connectivity are blocked. **NO TRADE — EDGE INSUFFICIENT.**

## Master defect register

The [prior operational register](FRR_01.md#open-issues-and-release-blockers) remains part of the release baseline. The [independent fixture](https://chatgpt.com/library?file_id=libfile_46f28a83002c81918ccf3b925634e9f9&account_id=personal) was replayed against the exact baseline before edits and again against the corrective working tree. The runner records the baseline Git HEAD in both files because the corrective source was still uncommitted. The after file is local evidence, with independent rerun against the published commit still pending.

| ID | Severity | Before | Corrective evidence and status |
| --- | --- | --- | --- |
| Q01 | Critical release blocker | Missing margin or execution evidence allowed sizing. Legacy displayed one lot. | Explicit required numeric checks, finite derived sizing, mandatory execution provenance. Form remains blocked for absent evidence. Legacy shows one entered lot's price risk and no sizing. Offline comparative replay remains explicitly simulated. PASS locally. |
| Q02 | Critical release blocker | T24:00:00+05:30 converted to a different local day. | Strict IST clock components and valid canonical date, matching reviewed session coverage and excluding same-day/expiry-day daily inputs. PASS on synthetic inputs. Actual special sessions and upstream convention remain BLOCKED. |
| Q03 | High | A→B→A returned B. | Append distinct successive values and deduplicate only against the preceding value. Synthetic A→B→A returns A. Historical conflicting values are explicitly unresolved without vendor ordering and excluded from the contract's model output. Assumes one collector writer. PASS locally for the synthetic sequence; authorized revision ordering remains BLOCKED. |
| Q04 | Critical release blocker | Hidden manual values of 3.2 and 88.5. | Both fields start unavailable and are explicitly hypothetical if entered. These fields do not qualify parity. PASS locally. |
| Q06 | High | NaN volume passed into EWMA. | Invalid prices and nonfinite/nonintegral volumes suppress model output. Malformed persisted OHLC rejects the response. The synthetic forecast recorder rejects invalid variance and chronology. PASS locally. |

[Before JSON](evidence/frr-02/scientific-before.json) · [After JSON](evidence/frr-02/scientific-after.json) · [Independent scientific report](https://chatgpt.com/library?file_id=libfile_76ab277780d481918523baddda120cec&account_id=personal)

## Requirements traceability and module status

| Requirement or module | Status | Evidence and scope |
| --- | --- | --- |
| Shared navigation, Command Centre, Markets, intelligence, risk and journal | PASS local regression | FRR-01 capabilities and archives remain. Browser exercised key FRR-02 routes. |
| Data Engineering collector | PASS synthetic | Replaced the FRR-01 imported pilot with the completed Data Engineering handoff in the existing integration directory. No duplicate worker. |
| Owner-only intraday reader | PASS synthetic | Separate DB binding and owner proxy. Four contract IDs. Read session-bounded 1m revisions as of cutoff and derive only complete 5m windows; record receipt and availability, suppress stale marks and show missing windows. Test uses actual handoff schema through PGlite and test HTTP transport, not hosted Neon. |
| Source separation | PASS synthetic | Dedicated DB/config, explicit SYNTHETIC or UPSTOX HISTORICAL. Live label unavailable. No assumption that trade timestamps qualify depth or OI. Independently dated depth, OI, live heartbeat and operational reconnect evidence remain BLOCKED. |
| Technical and volatility | PASS local | EWMA golden vector and separate Standard/Mini series pass, with warmup, malformed observation and unresolved-history gates. GARCH activation remains BLOCKED. |
| Manual Position Manager | PASS synthetic reference | All four Standard/Mini LONG/SHORT notional, gross P&L and stress vectors match. Missing marks or explicit costs suppress dependent outputs. No portfolio, actual broker margin, or position sizing. |
| Forecast/outcome evidence | PASS synthetic primitives | Immutable insert/replay, strictly earlier forecast clock, matching contract/product/session and eligible outcome time, and QLIKE verified in isolated DB. No route or scheduler automatically enrolls a study. Automated prospective capture and full candidate-intent reconciliation remain BLOCKED. |
| Shadow scanner | BLOCKED for simulated strategy replay | Displays no-trade and UNOBSERVABLE for each horizon with specific evidence dependency. No signal qualification, candidate strategy execution or automated sizing. |
| Weather, storage, CFTC, supply/demand and parity | BLOCKED for new data validation | Existing routes and provenance remain. Named-expiry Henry Hub and synchronized FX still unqualified. |
| Owner auth, protected APIs and private cache | PASS local / BLOCKED hosted | Anonymous denial and authenticated intraday API no-store tested locally. Requires owner-scoped preview secrets, approved DB and edge verification. |
| Deployment and rollback | BLOCKED for production | Preview only. No production or expenditure authorized. |

## Executed checks

- Independent suite — 24/31 baseline and 31/31 corrective working tree.
- Production build and TypeScript passed. 22 existing Node entries, six Flight/FRR pipeline entries, seven Python regressions, four Upstox handoff tests and 17 Quant reference tests passed. The Data Engineering wire-check result is supplier evidence; Product Engineering did not rerun that separate wire test.
- Chromium passed six routes at 1440 px and 375 px, anonymous rejection, authenticated intraday API no-store, four staged series, manual stress and no-trade scanner state. Local DB HTTP transport was simulated.

## Independent QA and operational acceptance

1. Pin the remote candidate commit. Repeat the independent fixtures with the SHA assertion pointed at that commit and compare output with the before/after JSON. Run TypeScript, production build, Node and Python suites. Compile Flight TypeScript modules to CommonJS; point FRR_TEST_LIB at the output and make test-only PGlite available for tests/flight-pipeline.test.cjs and tests/frr02.test.cjs.
2. Verify authorization by enabling preview-only owner access through managed configuration, then check anonymous 401, authenticated route/asset access, private cache and authorized service interactions. Do not disable Vercel protection to test. Confirm the dashboard omits stale/unknown observations and journal data stays owner-local.
3. Complete Basic/MCX read entitlement, Analytics Token and written cloud approvals. Supply a dedicated least-privilege intraday staging DB, reviewed manifest and appropriate staging mode. Reconcile four contract IDs, current-day REST, WebSocket and an observed regular session with the source. Check special sessions, corrections, repair, retention and cache behaviour. Keep live display disabled until signed acceptance.
4. Rollback by disabling FALCON_INTRADAY_MODE and FALCON_FLIGHT_MODE and stopping the worker. Restore the prior approved owner-protected preview with matching database bindings. The FRR-02 daily writer migration changes the old uniqueness rule. Keep the migrated DB and evidence; do not resume an FRR-01 writer against it. Use its independent original staging DB or keep ingestion disabled.
5. Send independent QA results and outstanding gates to the Product & Technology Lead before any production decision.
