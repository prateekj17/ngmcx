# FRR-04 interface hardening

3 December 2026 IST · Product Engineering · `falcon-v2-frr-04`

Frozen parent `e000aa8c9439a7841ac7d8e465d49e93cf2b8cdd`. D01 remains closed within FRR-03's independently accepted synthetic scope. The Product interface below is a **frr04.1 candidate**, pending Data Engineering agreement and independent Quant acceptance. **NO TRADE — EDGE INSUFFICIENT.**

## Versioned interface manifest

| Area | frr04.1 contract |
| --- | --- |
| Minute journal | Keeps the delivered `frr02.1` DDL and exact source, product, expiry and provider-key filters. A different producer repository or collector version requires a separately reviewed compatibility check. |
| Snapshot provenance | Reads only `public.falcon_frr04_snapshot` with exact `source` and `contract`. A dedicated `public.falcon_frr04_binding` row identifies the physical database's source and interface version. The API requires that binding for either mode. Synthetic and historical bindings are mutually exclusive. The snapshot FK and reader predicates defend against mixed-source rows. Live mode is unsupported. |
| Legacy snapshot archive | Keeps `falcon_frr_snapshot` in place for audit. The reader skips all rows in it because the schema supplies no source evidence. Direct journal-only replay against the delivered legacy DDL can still exercise minutes, with no snapshots. An API with a missing binding, mismatched binding or partial migration fails closed with private 503. |
| Snapshot clocks | `trade_event_ms` retains qualifying exchange trade event time. `available_ms` and `receipt_ms` are separate and both at or before cutoff. `provider_ms` retains a separate reported provider packet clock where supplied and must be at or before receipt for this proposal. Unknown source clocks are nullable and cannot qualify OI or depth. Equal latest receipt quarantines the snapshots for that cutoff. |
| Exact prices | Positive decimal text by value in the range 0.000000000000000001 through 99999999999999999999.999999999999999999, at up to 18 fractional decimal places after removing trailing zeros. Exact exponent notation from the producer is accepted within the same range. Strings remain in `exact.open/high/low/close` and snapshot `priceExact` as received. Source original means the value emitted by the producer. The existing Python producer's Decimal normalization uses its active decimal context, so it can round values before journal write. This reader cannot restore pre-journal digits. Producer agreement must specify its upstream limits separately. |
| Exact volumes | Journal payload volume is a base-10 nonnegative JSON integer token, through 9,223,372,036,854,775,807 per minute. The reader recovers the original integer token from the wire text and rejects decimal tokens, exponent tokens, strings and out-of-range integers. Exact one-minute and five-minute volumes are JSON strings in `exact.volume`. |
| Calculation and display | Exact bounded prices are compared as scaled integers, preserving original strings for the selected open, high, low and close. Five-minute volume is a BigInt sum through five times the single-minute maximum and is serialized as text. The terminal displays exact close text. Compatibility number aliases are limited to safe integers for volume and decimal round-trip equivalence for price, otherwise null. Price aliases are JS numbers for compatibility and are unsuitable for exact arithmetic. |
| Session and cutoff | Reviewed same-IST-day session `start` and `end` are UTC epoch seconds aligned to minutes. `cutoffMs` is UTC epoch milliseconds. Whole-second `cutoff` is accepted for archived synthetic configurations and converted once. Historical cutoff uses `Date.now()`. Event, availability and receipt stay separate. Minute eligibility begins at completion and requires both availability and receipt at or before the cutoff, including equality. |
| Five-minute alignment | UTC and IST share the same five-minute wall-clock grid. Start at the first grid boundary at or after session open. Drop a leading or trailing partial bucket, every in-progress bucket and every bucket with an excluded minute. Take maxima of the constituent availability and receipt clocks separately. |

## Migration, permissions and rollback

1. Keep the Product endpoint disabled until Data Engineering approves the numeric and timestamp ranges, capture identity rules, clock attestations and producer mapping. The [proposed snapshot DDL](evidence/frr-04/snapshot-proposal-frr04.1.sql) is a separate versioned migration for an approved database only. It was exercised in disposable PGlite.
2. Provision one dedicated physical database per source. A migration principal installs the original minute schema and the new snapshot schema, then explicitly inserts one binding. For example, `INSERT INTO public.falcon_frr04_binding VALUES (true,'SYNTHETIC','frr04.1')` initializes an isolated synthetic database. Verify names, source bindings, grants and rollback separately for each authorized target. A binding cannot prove physical isolation or the truth of a producer's source attestation on its own.
3. Use a separate Product database role with SELECT on the minute journal, snapshot table and binding only. Grant the future approved ingest role the minimum INSERT/SELECT it needs on its source tables. Deny both roles mutation of the binding. Validate role separation and backup/restore on the actual target before authorization.
4. Preserve the legacy archive as-is. An approved source-aware producer may append new captures to the versioned table using defensible original provenance. Never label legacy rows from a database filename, reader mode or assumption. No transport, producer migration or Windows collector change is included in this candidate.
5. Disable by clearing `FALCON_INTRADAY_MODE`. Leave archived tables and evidence intact. A code rollback can restore the FRR-03 Product version with its intraday endpoint disabled while source-safe binding is unavailable there. No collector restart, relabeling or database downgrade is needed.

## Defect register and release blockers

| Defect | FRR-03 observed discrepancy | FRR-04 disposition |
| --- | --- | --- |
| DE-INT-001 | An untagged legacy snapshot was exposed in historical mode. | Explicit binding and source predicates with an archived-data fence. Local candidate tests cover shared wiring, mixed-source restore and restricted roles. |
| DE-INT-002 | A precise price rounded to 300. A valid volume above the safe JS integer range was excluded. | Decimal and integer values are retained exactly from the emitted wire payload. Numeric contract and producer input precision remain subject to Data Engineering agreement. |
| DE-INT-003 | A minute-aligned opening offset and millisecond cutoff were rejected. | Minute-aligned reviewed sessions, wall-clock aggregation and exact cutoff comparison. |
| D01 | Closed in FRR-03's independent synthetic scope. | Preserved by rerunning the unchanged 91 scientific expectations. |

Release remains gated by independent acceptance of this pin, signed Data Engineering interface and producer approval, authorized Neon or hosted least-privilege and rollback acceptance, written vendor storage and display permission, and genuine four-contract operations and timestamp reconciliation. Prospective forecast evidence and strategy qualification remain outside FRR-04. OI/depth source clocks remain unqualified.

## Reproduction

Use Node 24, TypeScript 5.9.3 and test-only PGlite 0.6.1. Put PGlite and browser-only dependencies outside the app and expose them through `NODE_PATH`. Browser harness uses Playwright 1.65.2 and the Chromium 158 bundle from @sparticuz/chromium 158.0.0.

```bash
scripts/frr04/replay.sh "$(git rev-parse HEAD)" /path/to/FALCON_NG_FRR_03_Independent_Evidence.zip \
  /path/to/FALCON_NG_FRR_02_Data_Engineering.zip /tmp/frr04-replay
npm run lint
npm run build
node scripts/frr04/browser.cjs /tmp/frr04-browser.json
node --require ./scripts/frr03/register-test-ts.cjs --test tests/*.test.ts
node_modules/.bin/tsc --module commonjs --target es2022 --esModuleInterop --skipLibCheck \
  --outDir /tmp/frr04-lib lib/flight-intraday.ts lib/upstox-flight.ts \
  lib/flight-forecast-evidence.ts lib/manual-position.ts
FRR_TEST_LIB=/tmp/frr04-lib node --test tests/*.cjs
python3 -m unittest discover -s tests -v
(cd integrations/upstox && python3 -m unittest -v)
(cd integrations/quant-reference && python3 -m unittest -v)
```

The baseline discrepancy runner is also usable against a frozen FRR-03 checkout. The replay verifies source archive digests and supplier DDL, changes only the Git pin in temporary copies of the three independent runners and exercises actual supplier Python journal emission in disposable SQLite. The browser runs built Next.js against an isolated loopback SQL transport.

## Executed evidence

The checked-in results record implementation commit `f43ee2239fd7d13b5f0715d72752a6b1cb644842`, before adding the evidence files. Publication uses the same tested application sources. Replay from the exact published commit uses that SHA in the fixture guards.

| Suite | Result |
| --- | --- |
| Frozen FRR-03 discrepancy reproduction | [6 expected failures](evidence/frr-04/frr03-discrepancies.json) across the three defects |
| FRR-04 corrective results | [6/6 pass](evidence/frr-04/frr04-discrepancies.json) |
| Original scientific, boundary, and supplier/adversarial | [31/31](evidence/frr-04/regression.json), [41/41](evidence/frr-04/boundary.json), [19/19](evidence/frr-04/independent-adversarial.json) |
| FRR-04 adversarial and actual producer emission | [33/33 pass](evidence/frr-04/frr04-adversarial.json) |
| TypeScript and production build | [TypeScript pass](evidence/frr-04/lint.log), [build pass](evidence/frr-04/build.log) |
| Repository regression | [22 Node entries](evidence/frr-04/node-regression.log), [7 Node pipeline checks](evidence/frr-04/node-pipeline.log), [28 Python tests](evidence/frr-04/python.log) |
| Local authenticated and anonymous browser requests | [30 assertions pass](evidence/frr-04/browser.json) across desktop, mobile, shared database mismatch, missing schema and database outage |

Risk sizing, immutable forecast/outcome evidence and NO TRADE safeguards passed in the inherited replay. Local test personas and simulated transport establish fixture behavior only. Data Engineering sign-off should confirm upstream precision before normalization, source-assignment authority, physical DB binding, snapshot clock semantics and writer grants before any migration activation.
