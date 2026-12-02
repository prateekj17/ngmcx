# Flight Readiness Review FRR-01

2 December 2026 IST · Isolated branch falcon-v2-frr-01 · baseline 0dd9b0aaabd641fc8735e4b5b35e7124687a1475.

**Disposition** — independent synthetic UAT candidate. Hosted owner access, direct-feed operation and management release acceptance remain open. **NO TRADE — EDGE INSUFFICIENT.**

## Traceability and module status

| Requirement | Evidence | Status |
| --- | --- | --- |
| Continue Flight Mode | Branch derives from Take Flight closure. Historical datasets, frozen prospective protocols and prior UAT branches remain intact. | Met |
| Integrate Data Engineering | Reviewed read-only intraday/WS pilot under integrations/upstox retains tests and standalone guarded worker. Completed daily REST collector, additive archive and terminal view integrated. | Daily lane integrated. Intraday writer-to-terminal integration open. |
| Integrate Quant | Frozen Python references and golden data imported. Daily EWMA and Gaussian 95% band compare against the frozen golden case. | Retrospective context only. Prospective forecast/outcome ledger and qualified parity open. |
| API → database → intelligence → terminal | Synthetic REST transport creates four mapped series. Session coverage checked before atomic append. Real Next route reads seeded PGlite through an emulated Neon HTTP transport. | Local daily lane passed. Hosted and broker checks open. |
| Command Centre and Market Intelligence | Existing pages and navigation retained. Flight Readiness added to Command Centre. | Local browser pass |
| Standard/Mini, Technical and Volatility | Existing curves/spreads retained. Flight supplies Standard/Mini front/next daily archive, observed range, SMA 20 and EWMA context with eligible inputs. | Synthetic browser and numeric-reference pass |
| Weather, Storage, Supply/Demand, CFTC, Events | Existing modules retained and reached on desktop/mobile. | Local source-unavailable fixtures only |
| Shadow scanner | All three horizons display their evidence gates. Strategy Lab and Directional Research retained. | New scanner execution is open. No qualified signal. |
| Manual positions, risk and journal | Existing Manual Workspace, Risk and Journal modules retained. | Browser navigation and risk suite pass |
| Data Vault and Source Health | Existing Data Vault retained. Flight distinctly labels synthetic and historical and shows provider candle versus receipt times. | Upstox live/delayed/stale heartbeat and source health open. |
| Authorization and secrets | Owner gate requires server-only secret, signs an hourly HTTP-only session, denies anonymous access and returns no-store. Existing route checks retained. | Local pass. Hosted access and both authentication layers require UAT. |
| Migrations and recovery | Additive idempotent table; identical observation retry suppressed and distinct changes appended. Rerunning a verified date range repairs absent history. | Fixture pass. Hosted privileges, restore and scheduler open. |

## Executed checks

- TypeScript and optimized Next.js build. The first production build rejected an out-of-tree dependency symlink. In-tree dependencies resolved it.
- 22 existing Node entries and seven existing Python tests. Four Upstox pilot and 17 frozen Quant reference tests. Three synthetic Flight pipeline/volatility tests.
- Local Chromium exercised 17 modules at 1440 px and 375 px and captured 34 screenshots. Anonymous representative routes were rejected, and the authenticated Flight API returned four PGlite-backed series. Other APIs used unavailable fixtures. These results do not verify hosted authentication or a live connection.
- No production service, broker account or live trade was used.

## Open defects and blockers

| ID | Severity | Required evidence |
| --- | --- | --- |
| FRR-01-A | Critical release blocker | Confirm Basic approval, Analytics Token eligibility, read-only MCX scope and managed-cloud storage/display rights. |
| FRR-01-B | Critical release blocker | Verify hosted owner access, edge-cache isolation, DB roles and restore. Existing scheduled route requires separate approved service authentication under the owner-wide proxy before production use. |
| FRR-01-C | High | Check actual four instrument keys, approved calendars, expiry and completed candle timestamp/volume/OI semantics against an authorized session. |
| FRR-01-D | High | Connect guarded intraday pilot to the terminal only after authorized feed, disconnect/restart, overlap repair, watermark and automated health acceptance. |
| FRR-01-E | High | Scanner only shows research coverage. Prospective forecast/outcome ledger and named-expiry Henry Hub plus synchronized USD/INR remain unqualified. |
| FRR-01-F | Medium | Daily ledger deduplicates by content. A correction that reverts to an earlier payload cannot be reliably ordered without a trusted upstream revision identifier. Keep this lane outside point-in-time research. |

## Release and rollback checklist

1. Confirm Basic and MCX read scope. Obtain written rights for authorized worker collection, private managed-cloud retention, backups and owner-only display. Generate the Analytics Token after eligibility and store it only in the worker secret store.
2. Set a random preview-scoped FALCON_OWNER_PASSWORD. Use a dedicated Flight database with separate reader and writer privileges. Bind FALCON_FLIGHT_DATABASE_URL only to isolated staging. Keep upstream disabled until rights and operational settings are reviewed.
3. Review the instrument and calendar manifest. It requires four contracts with key, product, expiry and slot plus chronological sessions. Set FALCON_FLIGHT_MAPPING_HASH to its exact SHA-256, FALCON_UPSTOX_CLOUD_APPROVAL to the written approval reference, and MCX_DATA_AUTHORIZED to true only upon approval. Start the daily collector in staging against completed dates. The intraday pilot has a distinct guarded runner and storage schema.
4. Reconcile authorized completed sessions for both products against upstream data. Test disconnect, restart, retry, cutoff, quote permissions and restore. Confirm owner-only pages, asset and API protection, cache and separate service access. Verify authenticated hosted mobile and desktop UAT. Obtain explicit management acceptance before promoting anything.
5. Rollback by disabling FALCON_FLIGHT_MODE and stopping collection. Restore the previous accepted owner-protected artifact and settings. Preserve the additive table and history. Restore a database only under the separately verified recovery procedure.

## Evidence and reproduction

- [Data Engineering onboarding pack](https://chatgpt.com/library?file_id=libfile_a42cda23296081919f4cbc32632fe9e7&account_id=personal)
- [Phase 4 reproduction pack](https://chatgpt.com/library?file_id=libfile_9252ce1c21508191b03b602a40821c4e&account_id=personal)
- [Frozen research closure](MISSION_TAKE_FLIGHT.md)
- [Upstox Analytics Token](https://upstox.com/developer/api-documentation/analytics-token/) and [V3 Historical API](https://upstox.com/developer/api-documentation/v3/get-historical-candle-data/)

Run npm run lint and npm run build. Compile the three Flight library files to CommonJS using TypeScript. Point FRR_TEST_LIB to the output directory and make test-only PGlite available to Node before running node --test tests/flight-pipeline.test.cjs. Run Python unittest discovery in tests, integrations/upstox and integrations/quant-reference. The last suite uses NumPy and SciPy.
