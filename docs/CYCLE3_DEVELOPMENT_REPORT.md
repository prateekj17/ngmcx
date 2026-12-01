# FALCON NG Cycle 3 development report

1 December 2026 IST · Branch `falcon-cycle3-audit`.

**NO TRADE — EDGE INSUFFICIENT**

## Branch reconciliation

Cycle 2 base `a5353c3034479e23c8f90fcd2a6e1e6d3a765d13`. Parallel branch `falcon-cycle2-data-integrity` reviewed at `0dee1ffcd3a67d63c77441fa111af43ff25529e0`. Retained issue and capture chronology for freshness. Archive union was already present. The parallel parser's hard rejection of inventory arithmetic differences was superseded by explicit reconciliation that retains reported net change, inventory delta and implied flow. Existing Cycle 2 research and historical outputs are preserved. The integration commit records both parents.

## Official MCX recovery and replay

Retrieved the entire dated CSV from MCX's Date Wise UI on 1 December. File SHA-256 `fc9210cd5bdfdbb9460c32fe24b04ede488a28eb1da4a3080318c8cbd09cbb05`. Standard December expiry 28 December had O/H/L/C **334.90 / 339.40 / 322.90 / 327.40 INR per MMBtu**, volume **121,785 lots**, open interest **25,196 lots**. The official export also supplied cross-contract coverage for that session. The reconciler matched one existing Mini observation and appended 11 observations, with strict identity, date and SHA checks. New dataset totals **11,068 rows**. The original stays separate from the reconciled research results. [MCX dated export page](https://www.mcxindia.com/market-data/bhavcopy) · [Normalized source evidence](CYCLE3_MCX_RECONCILIATION.json).

| Replay | Missing contract bar | Expiry-boundary exits | Dataset-end exceptions |
|---|---:|---:|---:|
| Cycle 2 technical legacy | 4 | 169 | 0 |
| Reconciled technical legacy | 0 | 169 | 6 |
| Reconciled four-day sensitivity | 0 | 0 | 8 |

The six legacy dataset-end exceptions are five potential entries and one exit. The eight four-day cases are five potential entries and three exits across strategy-horizon cases. No synthetic bars, forced expiry fills or terminal exits were inserted. Five of 45 legacy result rows changed after reconciliation. The 4- and 7-day historical sensitivities still lack full exchange session evidence. See [all 180 reconciled rows](CYCLE3_RECONCILED_REPLAY.csv).

Independently regenerated and verified all **200 Cycle 2 result rows** using the archived original MCX CSV, the EIA history JSON and a fresh FRED DEXINUS download. The input hashes matched the Cycle 2 evidence. All keys and numeric fields matched the committed values at six-decimal CSV precision. This replicates the existing implementation on the source inputs. Separate execution-model validation remains required.

All 12 expiry dates in the published 2026 exchange launch calendars matched the archived dates for each product. The launch documents identify Standard at 1,250 MMBtu and Mini at 250 MMBtu. The official 27 November traded rows verify that session existed. The complete 2021–2025 calendars, amended expiry notices, timestamped session hours and historical margins remain unverified. [Official product specifications](https://www.mcxindia.com/products/energy/natural-gas) · [Standard launch circular copy](https://docs.publicnow.com/viewDoc?filename=116393%5CEXT%5C39CB619900331CBB7EB7B6A216BE1D75F2BCC3E5_6563C2C59E4C6B848A5C7DED160D2BDE30B6731E.PDF#page=4) · [Mini launch circular copy](https://docs.publicnow.com/viewDoc?filename=116393%5CEXT%5C39CB619900331CBB7EB7B6A216BE1D75F2BCC3E5_6563C2C59E4C6B848A5C7DED160D2BDE30B6731E.PDF#page=7).

## Execution and strategy research

The offline exposure ledger consumes sourced settlements, sourced contract metadata, session order, two independently sourced rollover fills, both leg costs, and per-lot margin histories. It preserves open positions and flags missing/expired marks, records realized results on the exit/roll date, and reports a mark-to-market drawdown lower bound when equity is missing. Margin shortfall is observational. The model does not assume intraday margin, liquidation or execution priority. Verified historical two-leg fills and margin data were unavailable, so the new ledger was tested with labeled fixtures and did not produce historical performance claims.

Four fixed hypotheses ran on the reconciled EOD archive. At the five-session primary research horizon, results below sum regime-level closed trades. The appendix retains other horizons, stressed costs, regime labels and unresolved counts. These are exploratory closed-trade results, in rounded INR. The forward protocol is frozen for a subsequent prospective sample.

| Five-session idea | Development | 2025 examined | 2026 examined |
|---|---:|---:|---:|
| Volatility breakout | 90,600 | −37,706 | −5,756 |
| 20-session momentum | 558,478 | 193,834 | −209,056 |
| Mean reversion | −40,756 | −6,484 | −80,831 |
| Winter long | −334,328 | 73,381 | 102,475 |
| Always long benchmark | −491,188 | −96,091 | −29,656 |

No hypothesis was profitable in all three periods. Momentum under doubled modeled costs lost ₹236,056 in examined 2026. Breakout had only two closed trades in 2025. Forward market regimes, execution costs and market capacity remain unqualified. [All 72 research rows](CYCLE3_HYPOTHESES_RESULTS.csv) · [Forward protocol](CYCLE3_FORWARD_PROTOCOL.md).

## Data integrity and verification

- Six held weather ZIPs, including nested archives, yielded **57,280 unique temperature and 14,320 unique daily records**, four cities, and **1,790 target dates from 2 January 2022 to 27 November 2026**. No conflicting keys or publication-availability labels. Two documented gap records were encountered across the scanned members. The audit distinguishes raw rows from deduplicated keys. No additional historical forecast dataset was downloaded because the live registry could not be audited. [Coverage and source hashes](CYCLE3_NOAA_ARCHIVE_AUDIT.json).
- The staged original MCX ZIP matched **50 of 115** audited source hashes. The previously recovered Mini original was independently matched in Cycle 2. No credentialed Neon audit was available. The deployed summary URL tried returned HTTP 404. No conclusion was drawn about whether tables or rows exist.
- Retrieved official CFTC Disaggregated Futures Only market `023651`, **1,068 unique weekly observations** from 13 June 2006 to 24 November 2026, all five positioning fields present and numeric. Response hash `e25b46776bfd544767c09f2aa8a2afb4fa9e9f3e037773b060a0e8679b5bc827`. Dates identify positions, not release vintages. No historical CFTC records were written to Neon. [CFTC public data API](https://publicreporting.cftc.gov/resource/72hh-3qpy.json).
- Four EIA public historical tables were retrieved and the route returned 60 months for each metric without an API key, through September 2026. Official weekly storage values were −24 Bcf for net change, arithmetic change and implied flow in the inspected report. The parser records mismatches without discarding valid releases and does not substitute implied flow for reported weekly change. Late-issued weather reports remain archived under the existing uniqueness key and are excluded from current intelligence. [EIA monthly](https://www.eia.gov/naturalgas/monthly/) · [Weekly release](https://ir.eia.gov/ngs/wngsr.json).
- Isolated embedded PostgreSQL tests exercised storage cron authorization, repeat-write suppression, revision/reversion persistence, response truncation, stale weather archiving and duplicate forecast suppression. Storage route and weather capture were invoked locally against injected upstream inputs, including the real official EIA report. Actual Vercel scheduling and remote Neon behavior remain unverified.

## Acceptance and outstanding work

18 Node test entries and seven Python tests passed. Optimized Next.js build, local dashboard/API smoke and diff whitespace checks passed. A dependency review with npm audit flagged critical Next.js and high PostCSS findings and proposed a major Next.js upgrade. The runtime used for the local build was Next.js 14.2.35. The framework/security upgrade requires its own compatibility pass before production rollout. No production merge, purchase, or live trading took place.

No user action is required to use the recovered MCX data or review the report. To complete live scheduling verification and inspect Neon coverage, supply access to an isolated deployment and its database through the platform's access controls. The other priorities are the full historical exchange calendar and amendments, dated margin schedules, timestamped executable roll prices, and point-in-time weather or event evidence. No further weather purchases or downloads are needed to complete the archive audit.

## Reproduce

Use `scripts/audit-g02-input.py` to stage the original audited CSV. Compile the three Cycle 2 TypeScript runners using the documented command in the Cycle 2 report. Check their JSON outputs with `scripts/audit-cycle2-results.py`. Apply `scripts/reconcile-mcx-bhavcopy.py` with the official file, session date and SHA-256 above, then pass the resulting JSON to the legacy, expiry and fixed-hypothesis runners. `scripts/audit-noaa-archives.py` lists the counts and input digests for held forecast ZIPs. `scripts/run-exposure-replay.ts` consumes a sourced execution manifest and supports standalone research on fills and funded equity.
