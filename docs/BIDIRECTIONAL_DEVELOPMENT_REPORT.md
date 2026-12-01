# FALCON NG bidirectional futures research

1 December 2026 IST · Branch `falcon-bidirectional-research` · Baseline `33493976b69031ecbcfbfb528397702f9ba4026c`

**NO TRADE — EDGE INSUFFICIENT.** LONG and SHORT each remain unqualified. This branch is an isolated research enhancement. The Cycle 5 UAT branch and its frozen prospective protocol remain unchanged.

## Existing strategy direction audit

| Existing family | LONG/SHORT implementation | Historical status |
|---|---|---|
| BT01, BT01b, LAB, LAB2, LAB3 | Breakout and compression can issue either sign. Efficiency, relative volume, OI and expiry filters gate breakout. Mean reversion can fade either side. | Legacy protected database routes reviewed in source. Old hosted outputs and original publication vintages were unavailable. |
| LAB4 | Failed breakout, trend pullback, exhaustion reversal and range reversion each have long and short predicates. | Pullback and exhaustion reproduced through the maintained technical archive runner. Other legacy variants remain source-audited. |
| GLOBAL1, HORIZON, G02 | Gas momentum and disagreement can issue either sign. GLOBAL1 adds directional FX confirmation and pullbacks. | Public-reference G02 rerun ends 5 April 2024. It uses daily reference dates as exploratory lags. It does not independently validate availability or reproduce the original protected GLOBAL1 database snapshot. |
| Fixed hypotheses | Volatility breakout, 20-session momentum and mean reversion can issue either sign. Winter-long and always-long are deliberately one-sided. | All committed historical fixed-hypothesis outputs reproduced. Always-short is a new comparator. |
| Backtest, daily research, uploaded CSV breakout, risk-limited replay | Execution and risk routines take signed exposure or explicit LONG/SHORT. The uploaded CSV strategy checks symmetric price, EMA, VWAP or volume rules where specified. | Code and fixture coverage. Historical output requires the original single-contract CSV, settings and margin assumptions. |
| Checklist, conditional quote planner and frozen paper runner | Both orientations are representable. The live Research Edition decision remains NO TRADE. | The bidirectional study does not change the existing forward runner or its gates. |

## Reproduction and directional results

Rebuilt all 452 previously committed rows. The original MCX input, official 27 November supplement, EIA history and FRED DEXINUS digests match the prior evidence. Exported 1,069 summary rows and 1,318 regime rows. Reconciled realized LONG plus SHORT trade counts and base/stressed P&L for all 191 combined breakdowns. The separately replayed side-only portfolios apply occupancy independently and can have different trades.

Five-session momentum, mixed archive, examined 2026. Figures in INR are rounded. Drawdown is based on closed trades.

| Portfolio | Trades | Win rate | Expectancy | Profit factor | Net P&L | Drawdown | Stressed net |
|---|---:|---:|---:|---:|---:|---:|---:|
| Long-only | 21 | 19.0% | −5,867 | 0.61 | −123,209 | 224,375 | −135,809 |
| Short-only | 24 | 41.7% | −3,353 | 0.65 | −80,472 | 99,478 | −94,872 |
| Combined | 45 | 31.1% | −4,646 | 0.61 | −209,056 | 285,825 | −236,056 |

Short-only momentum lost ₹81,222 on eight winter trades and gained ₹750 on sixteen other-season trades before stress in examined 2026. Those shorts all fall in the bearish trend bucket by the preregistered definition. The regime file separately reports bullish, bearish, sideways, high volatility, standard volatility and season slices where trades occurred. Combined side slices are descriptive decompositions, with side-only regimes available separately.

Five-session bearish hypotheses and comparators, mixed archive. Values show base / stressed INR and trade counts.

| Study | Development | 2025 examined | 2026 examined |
|---|---:|---:|---:|
| Bearish breakdown | 90,600 / 85,800 (8) | −37,706 / −38,906 (2) | −5,756 / −8,756 (5) |
| Bearish momentum | 367,669 / 316,669 (85) | 77,356 / 62,356 (25) | −80,472 / −94,872 (24) |
| Resistance rejection | 22,553 / 13,553 (15) | 17,675 / 15,275 (4) | 31,044 / 28,044 (5) |
| Always-short | 718,650 / 605,250 (189) | −31,872 / −70,872 (65) | −81,200 / −115,400 (57) |
| Always-long | −491,188 / −608,188 (195) | −96,091 / −132,091 (60) | −29,656 / −62,656 (55) |
| Cash | 0 / 0 | 0 / 0 | 0 / 0 |

Resistance rejection is positive after stress in these three mixed archive windows on **24 closed trades total**, including five from examined 2026. Mixed contract selection chose the Standard contract on all applicable sessions. The standalone Mini resistance-rejection run lost ₹13,214 in development, gained ₹10,264 in examined 2025 and lost ₹9,047 in examined 2026 before stress. Neither product nor direction qualifies.

Bearish fundamentals were registered separately. Exact storage release, timestamped five-year surplus, and independently verified as-of consumption revision histories were insufficient for a paired study. No synthetic signal, trades or performance were produced for this study. [EIA storage schedule](https://ir.eia.gov/ngs/schedule.html).

## Controls and limitations

- Standard and Mini use their product multipliers and separate eligible contract selection on the shared archive-derived calendar. In local adversarial tests, a short two-barrier touch stopped out first, adverse gaps used the open, favorable gaps capped at target, and the exact INR ledger reflected lot size and costs in both products. Missing margin provenance and insufficient stressed funding were flagged. A separate risk test checked margin-bound lot sizing, inverted stops and cost-adjusted reward. [MCX specifications](https://www.mcxindia.com/products/energy/natural-gas).
- The archive-derived calendar, 4-calendar-day buffer, simulated prices, fee model and closed-trade drawdowns are exploratory. Remaining dataset-end and other exceptions are retained in the source audit. There is no automatic rollover, verified fill, historical per-lot margin simulation in these archive tables, forward holdout or intratrade drawdown. Source-audited protected routes and input-specific legacy prototypes require the exact original data for numerical reproduction.
- Independent LONG and SHORT status cards are visible at `/directional-research`. Both show pending qualification. No trade signals are emitted.

## Verification

The optimized Next.js build, TypeScript check, 21 Node test entries, seven Python tests and loopback smoke checks were run. The smoke tested 12 pages and 25 protected method/route pairs against both missing and invalid authorization. No live trades, paid purchases, production deployment or production merges. Hosted UAT remains on the unchanged Cycle 5 branch.

## Reproduction

Stage and reconcile the MCX data as in Cycle 3, retaining the original audited source. Compile the existing replay runners and `scripts/run-directional-research.ts` with Node/TypeScript ES2022 CommonJS. Execute the latter with reconciled MCX JSON, EIA price history JSON and FRED DEXINUS CSV. Pass its JSON output and the target directory to `scripts/export-directional-evidence.py`.

[Directional metrics](BIDIRECTIONAL_SUMMARY.csv) · [Regime metrics](BIDIRECTIONAL_REGIMES.csv) · [Source digests and exceptions](BIDIRECTIONAL_SOURCE_AUDIT.json) · [New hypothesis registration](BIDIRECTIONAL_PROTOCOL.md)
