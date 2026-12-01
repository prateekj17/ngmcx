# FALCON NG V1 terminal integration

Baseline `6427e4b0995f1904f6831f7dab01678a7e093357` · isolated branch `falcon-v1-intelligence-terminal` · 1 December 2026 IST

**NO TRADE — EDGE INSUFFICIENT**

Reviewed the master log, bidirectional audit evidence and development report, both research protocols, and Cycle 5 release/UAT and rollback gates before implementing the landing page. Existing research pages and API routes retain their contracts and access controls. No changes to order logic, strategy qualification, production configuration or existing deployments.

| UAT finding | Resolution |
|---|---|
| UAT-001 | The root is the terminal. The existing manual dashboard and sample inputs are available at `/manual-workspace`. |
| UAT-002 | Terminal navigation links directly to the Research Edition, directional evidence, strategy lab, intelligence, events and vault. |
| UAT-003 | Root price and volume cards are derived from audited archived MCX bars. The last archived date remains visible. |
| UAT-004 | Responsive navy/gold interface with readable instrument metrics, candle and volume chart, and technical SMA 20 overlay. |
| UAT-005 | Product and expiry controls select actual Standard and Mini archived datasets. |
| UAT-006 | Connected-source status, last successful check, observation dates, and failure/retry behavior are visible in the root. |

Additional issues found in the baseline were the absence of a keyboard-accessible OHLC table on the landing page, inconsistent visibility of separate long/short qualification, and no at-a-glance distinction between recent connectivity and the observation date of actual evidence. The wrapped dashboard did not make the Research Edition easy to discover. For the terminal, the chart supports keyboard session inspection, a data table, and 14/30/60-session controls. The sidebar collapses on desktop and opens from a mobile menu. Research actions link to existing modules.

## Data lineage and limitations

The packaged chart contains 454 valid pre-expiry traded records across 11 contracts over the last available up to 60 sessions per contract, through 27 November 2026. The snapshot builder consumes the existing audited MCX export reconciled with the official 27 November supplement. The JSON preserves both SHA-256 values. Bars with missing, invalid or zero-volume records were excluded. The first Standard expiry displayed closes at ₹327.40 in the official 27 November export. The display uses archived bars, does not imply a live quote or fill, and does not change the original dataset or research results.

Operational and fundamental cards reuse `/api/intelligence`. The chart remains available when the API is unavailable and previously loaded source data retains its original check time after a failed refresh. Source quality, live scheduler validation and actual Neon coverage still depend on the isolated deployment's existing connectivity. The terminal keeps research qualification pending.

To regenerate the chart, create the audited and reconciled JSON as in the Cycle 3 report, then run:

```sh
python3 scripts/build-terminal-snapshot.py reconciled.json > lib/terminal-snapshot.json
```

## UAT and rollback

Run the existing release gates in the isolated hosted preview. At the root, switch products and expiries, switch the session range, toggle SMA 20 and inspect prices and volume with keyboard or chart table. Verify the Navigation, Research Edition, source health and no-trade status. Compare archive dates with the committed snapshot. Use an authorized source refresh to check hosted connectivity. Verify that prior research and manual routes remain reachable.

The supplied bidirectional UAT URL redirected to Vercel sign-in, so its hosted UI and data freshness were not verified in this build session. Rollback is a branch revert or restoring the prior isolated preview SHA. No database migration or scheduler changes are involved.

## Verification results

- TypeScript and optimized Next.js build passed. All 21 Node test entries and seven Python tests passed.
- Local optimized-server smoke checks returned 200 for 13 pages, including the terminal and legacy manual route. All 25 protected route/method pairs rejected missing and invalid authorization.
- Local Chromium checks passed at desktop and 375 px mobile sizes. Checks covered failure and retry against an intelligence fixture, populated source status, Standard-to-Mini and expiry selection, chart rendering and keyboard navigation, the OHLC table, sidebar controls, and mobile width. The fixture verifies rendering behavior. It does not verify hosted source connectivity.
