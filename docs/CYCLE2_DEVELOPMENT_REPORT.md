# FALCON NG Cycle 2 development report

1 December 2026 IST · Base `d145989fd99c72909b57008546ccc7dd21364d0c` · Branch `falcon-cycle2-integrity`.

**NO TRADE — EDGE INSUFFICIENT**

## Replay and expiry accounting

The original offline replay reproduced byte-for-byte across 11,057 MCX rows. Its 169 expiry-boundary exceptions span 54 contracts. The three missing exits and one missing entry all reference the same key, `NATURALGAS / 2026-12-28 / 2026-11-27`. The available dated upload contains only May 2027 Mini observations, with a zero-volume 27 Nov row, and matches its audited SHA-256. The standard December row is corroborated by public reporting, but sources disagreed on the close. The official dated request was unsuccessful. The missing bar remains quarantined. [Broker OHLC](https://upstox.com/commodity-market-trading/mcx-naturalgas-price/) · [Independent report with different close](https://chartmine.ai/commodity/natural-gas-price/).

Three research scenarios use a fixed calendar-day cutoff. They skip new entries at or after the cutoff and close an existing position on the first eligible session at or after the cutoff, subject to existing stop/target rules and a real same-contract bar. They carry completed cross-period trades in their entry cohort and keep unresolved outcomes separate.

| Rule | Expiry-boundary exits | Other unresolved | Cutoff closes | Entries skipped | Cross-period outcomes retained |
|---|---:|---:|---:|---:|---:|
| Reproduced legacy | 169 | 4 | 0 | 0 | 0 |
| 2 days | 50 | 5 | 135 | 148 | 3 |
| 4 days | 0 | 5 | 162 | 476 | 3 |
| 7 days | 0 | 5 | 166 | 1,330 | 3 |

Counts are strategy-horizon events. Scenario paths can produce additional missing-entry attempts because earlier closes free the strategy to enter sooner. All three scenarios failed to produce a configuration profitable across all three examined periods. With the four-day cutoff, one-session trend pullback returned ₹10,866, −₹25,350 and −₹18,934 across development, 2025 and examined 2026. The four-day case is reported as a sensitivity. It is not selected as a production rule.

Archive expiry dates and observed sessions are proxies. A same-contract pre-expiry close scenario is distinct from rollover execution. A verified rollover requires an explicit contract selection rule, signed exchange calendar, both executable prices, spread costs and margin for transition. This branch does not roll positions. Cost settings are configurable for research. Reported runs retain the illustrative ₹0.40/mmBtu plus ₹100 round trip and doubled-cost stress, and a minimal prior-volume filter. Historical executable depth, fees, tax, margin, sizing and mark-to-market drawdown remain open. Closed-trade drawdown and trade-level dispersion are reported. Unresolved trades can bias P&L.

## Separating technical and global research

The technical-only replay is retained, with all three legacy time periods. A separate public-reference replay uses the original G02 rules and combines available EIA RNGC1 with FRED DEXINUS. It ends 5 April 2024, with 607 usable and two missing reference joins after warmup. Neither FX vintage availability nor prompt-contract rolls have been verified. FX in this G02 comparison is a coverage gate. This reproduces the algorithm with different data, while the original G02 Neon result remains unverified.

Global momentum at one session returned ₹188,384 across 402 closed trades and lost ₹52,816 under cost stress. Five sessions produced ₹485,178 on 119 trades, but two- and ten-session momentum lost money and the sample is development-only. The public-reference run had 106 expiry exclusions across all strategies and horizons. No rule is qualified. Intraday, out-of-sample, seasonal and regime qualification require independent data. [Complete replay results](CYCLE2_REPLAY_RESULTS.csv).

## Data, schedules and dashboard

- Corrected weather freshness to use model issue time. Re-fetching an old forecast cannot make it recent. The revision endpoint reports partial and unavailable coverage, rejects stale inputs, and retains its database uniqueness on city and issue time.
- Storage capture checks units, requires response totals to match returned rows and requests up to 5,000 weekly observations. It serializes writes and stores a new observation only when the newest stored value changes. It retains reversions and archived report payloads. The archive merges older vintage-only weeks and can fall back to a published report already stored. No existing rows were deleted or compacted. Live API total and production archive completeness still require credentialed verification.
- The dashboard exposes current weather issue time, upcoming published EIA releases, contract inventory with last observed sessions, and direct navigation to research and data health. The 3 Dec EIA event is a schedule entry that expires automatically after the announced time. It is not a detected historical release.
- The event runner supports 5, 15, 30 and 60 minute horizons with a one-minute sampling tolerance, same-contract marks, temporal availability checks and overlapping-event IDs. It supports rollover and disruption events. Fixtures verified horizon selection and overlap labeling. No real intraday effect estimates were made.
- The 25 Nov EIA official release JSON was retrieved again. Its Lower 48 figure and benchmark remain 3,858 and 3,778 Bcf. [Source](https://ir.eia.gov/ngs/wngsr.json). [Data inventory](CYCLE2_DATA_INVENTORY.md).

## Acceptance and next work

17 Node test-runner entries and seven Python tests passed. The optimized Next.js build and local intelligence endpoints passed. An embedded PostgreSQL instance with injected upstream data confirmed cron authentication, duplicate suppression, revision capture, reversion capture and rejection of a truncated response. Concurrent deployed Vercel/Neon execution and any external weather scheduler remain unverified. No production deployment, merge, infrastructure purchase or trade took place.

Verify both scheduler runs and read-only data inventory in an isolated deployment. Obtain the 27 Nov exchange file and amended expiry/session calendars. Add executable roll and margin data before advancing strategy qualification. Validate point-in-time inputs and freeze hypotheses before independent forward testing. No user action is needed for the completed work. If the original exchange file cannot be recovered independently, the specific useful input is the day-wide MCX Bhavcopy for 27 November 2026. For the live scheduler checks, provide access to an isolated deployment through the platform's secret manager when available.
