# FALCON NG Cycle 5 development report

1 December 2026 IST · Baseline `13058b7914014e52a11088d25cb0bc477fb98590` · Branch `falcon-cycle5-research-rc`

**NO TRADE — EDGE INSUFFICIENT**

## Controls and verification

The forward entry point now takes three independently hashed inputs and checks the calendar hash against the frozen policy. It derives candidate and benchmark fills from one predeclared daily-bar policy. It disallows caller-supplied paper fills, enforces one lot, reconciles each enrolled signal to executed, rule-based skipped or unresolved, and requires complete rows for every independently expected session and contract. Qualification rejects externally constructed or altered replay summaries, mismatched funded evidence, unresolved signals, or insufficient/missing margin. The close occurs at the stop, target, last verified pre-expiry session close, or fifth-session close, according to the frozen priority. The stress run uses identical paper fills and doubles per-leg costs. The tests cover same-bar ambiguity, expiry, stops and targets, missing sessions/contracts, an injected close, altered sizing, altered result summaries and inconsistent capital. Independent review still establishes source and calendar authenticity.

A fresh install from the committed dependency lock reported **zero npm audit findings**. Optimized Next.js build, TypeScript, **20 Node test entries** and **seven Python tests** passed. **11 pages** returned 200 and **25 protected method/route pairs** rejected both missing and invalid authorization in a loopback optimized-server fixture. Embedded PostgreSQL checks confirmed duplicate-write suppression for storage and weather and storage revision/reversion capture. The branch has a read-only CI workflow. Hosted CI and live infrastructure were not used for these results.

All **452** committed historical rows were independently reproduced at their published precision (200 Cycle 2 and 252 Cycle 3), preserving unsuccessful hypotheses. No additional historical factor effect, historical funded result, or prospective pass was claimed.

## Historical execution source work

- Retrieved the official MCX 2026 standard futures specification, SHA-256 `2f15e2ecc7f610686307d667b94c0788659b8a58acc539ec8bef96e7711cb74a`. It specifies 1,250 MMBtu, ₹0.10 tick size, minimum initial margin of 10% or the SPAN requirement if higher, and minimum extreme-loss margin of 1%. These are product rules rather than actual clearing and broker margins on individual sessions. [MCX contract specification](https://www.mcxindia.com/docs/default-source/products/contract-specification/natural-gas/natural-gas-january-2026-contract-onwards2ff2141b-f6e4-4b6a-9f0e-59f260cecf9b.pdf).
- Verified MCX's published holiday table shows 24 November 2026 morning closed/evening open and both sessions closed on 25 December. An independently complete session/contract coverage manifest still needs historical special sessions and expiry amendments. [Official MCX calendar](https://www.mcxindia.com/market-operations/trading-surveillance/trading-holidays).
- Acquired and inspected the official 1 December MCXCCL SPAN archive. It contains **12 Standard/Mini futures reference prices** across six expiries for each product. The hash-pinned inventory records raw risk parameter field `p`. These parameters do not certify a settlement price, rollover fill or margin requirement. The historical request for 27 November returned an error, and no dated margin was inferred. [MCXCCL archive portal](https://www.mcxccl.com/risk-management/daily-span-risk-parameter-file) · [Exact SPAN ZIP](https://www.mcxccl.com/docs/default-source/market-operations/daily-span-risk-parameter-file/2026/december/mcxrpf-20261201-0610-01-i.zip) · [Evidence inventory](CYCLE5_SPAN_EVIDENCE.json).
- Existing official MCX bhavcopy remains valid for date-specific OHLC and reported volume. Corroborating date-matched settlement series and independently timestamped executable prices for both rollover legs remain outstanding. No SPAN or market records were written to Neon.

## Independent factors

| Factor | Evidence retained | Qualification gap |
|---|---|---|
| Weather | NOAA city forecast archive and official observed degree-day source | Historical first-availability evidence, geographic completeness and frozen defensible gas-demand weights |
| EIA storage | Published weekly releases, separate net change/flow and archive revisions | Timestamped vintage series matched to decision times |
| CFTC positioning | Official weekly market observations | Acceptance dataset pairing each revision with actual publication time |
| Production, consumption, LNG | Published monthly EIA series | Point-in-time releases and revision history |
| NYMEX and USD/INR | Archived EIA futures references and FRED series | Executable contract rolls and publication-aligned observations |

The 2026 momentum deterioration remains descriptive evidence. Cycle 4 already showed losses across volatility regimes and on both sides. Reproduction confirmed the historical underlying rows. No weights or thresholds were tuned against examined results. National demand-weighted HDD/CDD remains blocked by complete comparable regional forecasts and historical gas-use weights. Population-weighted observations do not establish national gas-demand weighting. [EIA degree-day methodology](https://www.eia.gov/energyexplained/units-and-calculators/degree-days.php).

## Operations and release disposition

The Vercel definition declares daily storage at 19:15 UTC (00:45 IST next day). The repository's MCX GitHub workflow contains a conditionally enabled schedule at 20:30 UTC (02:00 IST next day). The weather archive pilot is manually dispatched. These declarations do not prove actual production enablement, runtime URLs or execution receipts. No new ingestion jobs were activated.

**Local Research Edition candidate passed. Hosted operational readiness remains pending.** No authorized live Neon connection or verified isolated hosted alias was available in the session. Actual database capacity, live duplicate suppression, scheduler receipts and stable URL checks remain unverified. The next user action, if hosted UAT is desired, is to grant scoped non-production project and Neon access using platform controls and identify the scheduler owners. No credentials in conversation. No purchases, production merges, production changes or live trades.

[Release checklist, UAT and rollback](CYCLE5_RELEASE_READINESS.md) · [Prospective procedure](CYCLE5_PAPER_RESEARCH.md) · [Frozen protocol](CYCLE3_FORWARD_PROTOCOL.md)
