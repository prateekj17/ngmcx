# FRR-03 journal-to-reader contract repair

3 December 2026 IST · Product Engineering · Branch `falcon-v2-frr-03`

Frozen parent `042c2072746c07e408a980b169e5140abe61672d`. Candidate for Quant Research Review and Data Engineering schema sign-off. Release remains on hold. **NO TRADE — EDGE INSUFFICIENT.**

## Producer-to-reader manifest

Authoritative producer is Data Engineering collector **0.3.0**, interface **frr02.1**. The acceptance schema is byte-identical in the [supplier handoff](https://chatgpt.com/library?file_id=libfile_f4319c33a440819186e4a341bcac0984&account_id=personal) and [independent fixture package](https://chatgpt.com/library?file_id=libfile_daf619c8309c8191b84b33da3d22dfb4&account_id=personal). The repository holds a verbatim [DDL evidence copy](evidence/frr-03/data_engineering_schema.sql), SHA-256 `bdc8c631bc5692640d2d12c4081fc0f1109887395d28c7647cfbec6969d3bd36`. Review sources were the delivered DDL, VERSION, FRR02_HANDOFF.md, ledger.py and interface_fixture.json.

| Producer field | Product reader contract |
| --- | --- |
| `source`, `contract` | Exact source and full `UPSTOX:<product>:<expiry epoch ms>:MCX_FO\|<key>` predicates. Existing reviewed four-contract manifest supplies exact keys, product and expiry. `SYNTHETIC` selects `SYNTHETIC`. The existing `UPSTOX_HISTORICAL` mode selects `UPSTOX_STAGING` under the existing authorization gate. |
| `session_ist`, `event_ms` | Canonical same-day IST session and exact UTC millisecond start on the 1m grid. Start is inclusive, end exclusive. Completed bars require event plus 60 seconds at or before cutoff. |
| `available_ms`, `receipt_ms` | Both at or before cutoff. Required chronology is completion ≤ availability ≤ receipt. The returned minute preserves `eventMs`, `availabilityMs` and `receiptMs`, and first eligible observation clocks `firstAvailabilityMs` and `firstReceiptMs`, using earliest receipt and capture tie-break. The delivered DDL supplies no separate DB insertion clock. Public request config and legacy candle aliases `start` and `received` are in UTC seconds. |
| `revision_order`, `capture`, `content_hash` | Highest eligible trusted order wins, including A→B→A. Exact order is compared as an integer and returned as a string. An equal-order conflict at any visible revision, or differing evidence mixed with unordered observations, yields `ORDER_UNRESOLVED`. Identical unordered evidence retains the earliest capture. The eligible minute carries its order, capture and digest. |
| `payload` | JSON vector of four positive decimal strings and safe nonnegative integer volume. Malformed rows are `INVALID`; no prior value replaces them. Eligible `bars1m` and `bars5m` are the only candle arrays. The state arrays record missing, invalid and ambiguous intervals separately. |
| Derived 5m | All five consecutive eligible minute starts are required. Use first open, max high, min low, last close and summed volume. Preserve max availability and receipt. Completed windows with exclusions expose an explicit state without contributing an OHLCV row. Partial windows contribute no completed candle. |
| `falcon_frr_snapshot` | Existing compatibility read in epoch seconds for receipt and nested milliseconds for exchange trade time. Snapshot age reports stale independently of historical candle completeness. OI and depth remain unavailable as exchange-timed evidence. The legacy snapshot table has no source column and requires physically separate synthetic and approved historical databases. |

## Compatibility and rollback

- The server reads `falcon_frr02_minute` directly with SELECT. Apply the supplier DDL through an approved migration principal if the journal has not been provisioned. Use a dedicated Product reader principal with SELECT on the journal and snapshot tables. Schema and transport errors produce private `503 UNAVAILABLE`. There is no runtime DDL, backfill, write or fallback to `falcon_stage_candle`.
- Preserve collector settings, data and migration history. Keep the legacy table for archived fixtures. To roll back the Product change, clear `FALCON_INTRADAY_MODE` first to disable the endpoint, then restore the prior approved Product version if needed. Leave its intraday lane disabled against the frr02.1 journal. No DB downgrade or collector restart is required.
- Forecast evidence remains opt-in research. Journal exclusions cannot enter eligible candles. The existing immutable forecast/outcome ledger and scanner controls retain their separate evidence gates.

## Defect register

| ID | Frozen baseline | Candidate disposition |
| --- | --- | --- |
| D01 | Legacy table read; four failures independently reproduced | Product repair implemented and replayed against frr02.1. Formal closure pending independent Quant acceptance and Data Engineering review. |
| Q01, Q02, Q03, Q04, Q06 | Closed in applicable synthetic lanes under FRR-02 | Existing checks retained. Genuine calendar, authoritative source ordering and actual-session qualification remain release gates. |

## Remaining release blockers

1. Independent Quant sign-off on this exact Git candidate and Data Engineering schema review for D01.
2. Approved isolated Neon target, exact-role grants, TLS and data/backup restore validation. Hosted owner-only access, edge cache isolation and separately approved service authentication require acceptance.
3. Written authorization for managed storage, retention and display. Genuine session reconciliation for the four instruments, special-session calendars, final-minute capture, corrections, reconnect/gap repair, retention and persistent operational health require sign-off. Individual OI/depth source clocks remain unqualified.
4. Prospective forecast enrollment and target reconciliation, candidate intent lifecycle, qualified execution evidence, named-expiry Henry Hub and synchronized FX remain open for the related features. GARCH activation and scanner signal qualification are pending.

## Reproduction

Use Node 24, TypeScript 5.9.3 and test-only PGlite 0.6.1. Install test-only modules outside the application and include their containing directory in `NODE_PATH`. From the clean checked-out candidate, run:

```bash
scripts/frr03/replay-independent.sh "$(git rev-parse HEAD)" /path/to/FALCON_NG_FRR_02_Independent_Fixtures.zip /tmp/frr03-replay
npm run lint
npm run build
node_modules/.bin/tsc --module commonjs --target es2022 --esModuleInterop --skipLibCheck \
  --outDir /tmp/frr03-lib lib/flight-intraday.ts lib/upstox-flight.ts \
  lib/flight-forecast-evidence.ts lib/manual-position.ts
FRR_TEST_LIB=/tmp/frr03-lib node --test tests/*.cjs
node --require ./scripts/frr03/register-test-ts.cjs --test tests/*.test.ts
python3 -m unittest discover -s tests -v
(cd integrations/upstox && python3 -m unittest -v)
(cd integrations/quant-reference && python3 -m unittest -v)
node scripts/frr03/browser.cjs /tmp/frr03-browser.json
```

The browser test also uses Playwright 1.65.2 and Chromium 158 via @sparticuz/chromium 158.0.0. The built Next.js process uses a loopback mock Neon HTTP transport that executes actual SQL against PGlite. The fixture runners retain all independent expectations and change only the Git SHA pin in temporary copies. The local tests establish no hosted or genuine market-data status.

## Regression and rollback evidence

Evidence records source implementation commit `1dcb9265b203570cf1955f3f4b37c8cfed3fdb17`. The subsequent evidence commit adds this report and test outputs. The exact published HEAD is the pin for the independent rerun.

| Acceptance surface | Local result | Evidence |
| --- | --- | --- |
| Original scientific requirements | 31/31, including Q01, Q02, Q03, Q04 and Q06 | [Expected vs actual](evidence/frr-03/regression.json) |
| Expanded boundary checks | Parent 37/41. Candidate 41/41, including all four D01 checks | [Frozen parent](evidence/frr-03/boundary-frozen-parent.json) · [Candidate](evidence/frr-03/boundary.json) |
| D01 direct checks | Four contracts had five 1m bars and 5m volume 25 each. Middle revision close was 304. Same-order conflict was ORDER_UNRESOLVED. | [Machine results](evidence/frr-03/boundary.json) |
| Point-in-time and exclusion supplement | Receipt and availability separated, A reversion preserved, future observations excluded, mixed ordering unresolved, malformed session and payload rejected, partial and missing windows excluded | [Node pipeline](evidence/frr-03/node-pipeline.log) |
| Risk, manual exposure, forecast evidence, scanner | Missing margin and execution evidence block sizing. Four position vectors, immutable forecast/outcome checks, and required no-trade state passed. | [Boundary evidence](evidence/frr-03/boundary.json) |
| Language and build suites | TypeScript and production build passed. Node 22 existing entries plus seven pipeline tests. Python seven import, four collector fixture and 17 reference tests. | [TypeScript](evidence/frr-03/lint.log) · [Build](evidence/frr-03/build.log) · [Node](evidence/frr-03/node-regression.log) · [Python](evidence/frr-03/python.log) |
| Browser and route failure modes | 28 assertions. Six routes at 1440px and 375px, anonymous 401 with no database queries, private no-store, four-contract synthetic data, visible ambiguity and NO TRADE, missing schema and unavailable DB both private 503. | [Expected vs actual](evidence/frr-03/browser.json) |

The missing-schema test renamed the journal inside the disposable database and verified the endpoint withheld all data. This exercises the fail-closed path used when the intraday lane lacks its required schema. Configuration rollback clears the intraday mode. Deployment rollback and actual database restore remain separate hosted acceptance gates.
