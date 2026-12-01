# FALCON NG Cycle 4 readiness report

1 December 2026 IST · Baseline `ddb89dbffa21d2bcb5daade2701866959d6d3a4e` · Branch `falcon-cycle4-readiness`

**NO TRADE — EDGE INSUFFICIENT**

## Security and compatibility

Pinned Next.js 16.4.6, React and React DOM 19.2.0, and PostCSS 8.5.23, including the transitive PostCSS override. The committed npm lockfile pins the complete dependency tree. The framework's required Node minimum is declared as 20.9. The former `next lint` wrapper was replaced by the repository's TypeScript check because that command was removed in Next 16. The optimized Turbopack build, TypeScript, 19 Node test entries, seven Python tests, and optimized-server route smoke checks passed. npm audit reported **zero known findings** for the locked tree. This is a dependency-advisory check, not a penetration test. Recharts 2.x emitted an upstream deprecation warning during install and remains installed to preserve current behavior. [Upgrade guide](https://nextjs.org/docs/app/guides/upgrading/version-16).

## Funded replay and prospective validation

The fixed strategy engine emits verifiable intended next-session entries. The funded adapter matches each recorded entry to the preceding session's signal, contract and side, then supplies actual manifest actions, marks and initial funded balance to the existing exposure ledger. It checks for repeated or overlapping opens, retains unresolved positions, and reports realized and unrealized P&L separately. Marks missing margin provenance produce incomplete margin coverage. A close or roll requires supplied sourced fills. Both roll legs and costs are represented, and exposure periods with missing marks remain unresolved rather than interpolated. Closing rules and provenance still require independent verification before qualification.

The forward runner applies the committed five-session protocol. Its checks cover a freeze date after examined history, aligned candidate and always-long calendars, 12 months, 60 completed positions, complete supplied-session equity and margin, a 10% drawdown limit, cash and always-long comparisons and a one-sided circular 20-session block bootstrap with a four-hypothesis family adjustment. Stress doubles the manifest's per-leg modeled costs. Source records must put all stressable friction in those cost fields. It fingerprints every input file. A numerical pass retains review-required and research-only status. No genuine forward evaluation or funded historical result was produced because executable fills and dated margins are still missing. [Frozen protocol](CYCLE3_FORWARD_PROTOCOL.md).

The [MCXCCL daily SPAN file portal](https://www.mcxccl.com/risk-management/daily-span-risk-parameter-file) is a first-party source lead. A published copy of exchange circular MCX/TRD/550/2026 confirms non-agricultural trading hours of 09:00–23:55 IST from 2 Nov 2026 through 12 Mar 2027. This establishes the published normal hours for that interval. Historical amendments, holiday and special sessions, per-session clearing margins and any broker add-ons still require separate validation. No margin amounts or roll prices were imputed. [Exchange circular copy](https://bigul.co/assets/Revision-in-Trading-Hours.pdf).

## Historical regression and momentum

Independently regenerated all **452 committed rows** and compared every published numeric field. The 200 Cycle 2, 180 reconciled Cycle 3 and 72 fixed-hypothesis rows matched at six-decimal table precision. Source hashes matched the previously pinned MCX audited CSV, the official 27 November supplement, EIA price history and FRED DEXINUS. Both baseline and repaired evidence remain intact.

Five-session momentum with the existing four-calendar-day sensitivity and unchanged cost assumptions:

| Examined cohort | Trades | Standard volatility net | High volatility net | Total net |
|---|---:|---:|---:|---:|
| 2025 | 49 | ₹111,106 | ₹82,728 | ₹193,834 |
| 2026 | 45 | −₹126,662 | −₹82,394 | −₹209,056 |

Standard-volatility nonwinter longs lost ₹78,009 across 11 trades in examined 2026. Standard-volatility winter shorts lost ₹81,222 across eight trades. High-volatility longs outside winter lost ₹63,666 across three trades. Overall winter P&L moved from ₹231,200 on 20 trades to −₹62,756 on 15 trades. These are descriptive decompositions, with overlapping category summaries and small cells. They do not establish economic causes. No thresholds were tuned and no historical candidate gained qualification. [All momentum cells and source hashes](CYCLE4_MOMENTUM_REGIMES.json).

## Fundamentals, operations and dashboard

- The intelligence page integrates source-labeled CFTC managed-money archive status, public EIA production, consumption, LNG export and electric-power metrics, existing storage and forecast vintages, source-date indicators, contract archive and database status. Agreement stays unqualified pending comparable publication evidence. The application does not aggregate differently dated indicators into a trade signal.
- Independent factor study tooling requires sourced UTC availability and outcome windows. It selects the latest available revision per period, rejects conflicting same-time values and excludes unknown publication date or future revisions. Actual historical contribution estimates for weather, storage, positioning, production/consumption/LNG, NYMEX and USD/INR await vetted release vintages and matched outcome data. Existing CFTC observation dates, NOAA run initialization dates, and revised daily or monthly archives are insufficient by themselves.
- NOAA/EIA regional population-weighted degree days are a free observed-weather reference. Gas-demand weighting additionally needs frozen historical regional gas use weights, seasonal coverage checks and a forecast vintage for each applicable region. The helper fails closed for missing regions or mixed observed/forecast evidence. No national series was asserted or downloaded for ingestion. [EIA degree-day methodology](https://www.eia.gov/energyexplained/units-and-calculators/degree-days.php) · [NOAA degree-day data](https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/cdus/degree_days/).
- Added authenticated, no-cache, read-only relation sizing and existence diagnostics. The route reports actual relation and index bytes with estimated rows and separates absent tables. Embedded PostgreSQL checks passed for repeat storage capture, revision/reversion and diagnostic authentication and coverage. Live Vercel scheduler receipts, real Neon sizes and remote coverage remain unverified. No historical data was deleted and no new dataset was ingested. Existing indexes and duplicate retention may be investigated after obtaining actual size and query statistics.

## Verification and next access

No production merge, paid purchase, infrastructure upgrade or live trade. Review the isolated branch and its lockfile. To verify remote scheduling and real coverage, provide an authorized **non-production Vercel project or deployment and isolated Neon connection** through the platform's access controls. Do not share tokens in conversation. Historical qualification remains dependent on the dated exchange evidence and prospective data described above.

## Reproduction

Run `npm ci`, `npm run lint`, `npm audit` and `npm run build`. The Cycle 3 report describes staging and supplementing input. Compile the existing replay runners and the Cycle 4 scripts with the same `tsc` options, then use `audit-cycle2-results.py` and `audit-cycle3-results.py` to reconcile committed comparisons. `audit-momentum-regimes.ts` generates the aggregate evidence. `run-strategy-exposure.ts`, `run-forward-validation.ts` and `run-factor-observations.ts` consume sourced manifests and report explicit missing evidence.
