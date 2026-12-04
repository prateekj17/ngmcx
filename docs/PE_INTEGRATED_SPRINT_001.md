# FALCON NG · Integrated Development Sprint 001

The isolated PE candidate starts from the published Sprint 003 status revision `259e42f5f42e8bdd2d1c72981704c822db831cb5`. The integrated terminal reads an in-process fixture adapter with four exact December/January Standard/Mini identities. It preserves the explicit expiry selection and shares it with the existing manual Navigator.

- The candlestick desk uses the existing interactive chart and five derived fixture resolutions. It shows the latest contiguous complete run and labels an incomplete latest interval explicitly. Displayed movement is measured candle displacement.
- Volume, OI and depth show individual acceptance and receipt states. Stale OI/depth values are withheld against the fixed fixture cutoff. The 10-minute age rule exercises the display and has no production authority. Qualified freshness remains unavailable.
- Radar compares current interval coverage and keeps an in-session watchlist. Navigator preserves the existing browser-local journal with manual fills, corrections, export and restore. Guardian reports fail-closed risk and expiry gates while accepted contract policy is integrated. Lab retains the frozen parent set and QRI-005A synthetic corrective-scope result.
- No database, credential, genuine-data route or order route is needed in the isolated preview.

## Owner-only UAT

Start from the exact candidate checkout. Use Node 22 or later. Set a unique random owner password of at least 24 characters in the launch environment. Open the printed loopback URL and sign in as `owner`.

```bash
npm ci
npm run build
read -rsp 'Preview owner password: ' FALCON_OWNER_PASSWORD
export FALCON_OWNER_PASSWORD
FALCON_SYNTHETIC_PREVIEW=1 npm run start -- --hostname 127.0.0.1 --port 49362
```

Preview root redirects to the integrated terminal after owner authentication. The server admits the integrated terminal, manual Navigator, readiness and risk views. Its route allowlist blocks upstream APIs and collection routes. Vercel Git previews of this branch select the same isolation profile automatically. Use a unique preview password and verify owner access before UAT.

## Monday, 7 December · Local-data integration checklist

- [ ] Confirm the authorized local export path, DE schema and manifest checksums. Pin the adapter revision and review the allowed purpose and retention limits.
- [ ] Capture exact MCX instrument identity and exchange session/expiry versions for all four contracts. Compare Decimal price, lot, tick, and units with ratified specifications before enabling contract-dependent behavior.
- [ ] Import a closed, read-only sample in a separate local profile. For each instrument verify trusted receipt, verified commit visibility, read watermark, and independent price, volume, OI and depth qualification.
- [ ] Exercise wrong contract, no data, stale, replay, out-of-order recovery, conflicting revisions and quarantine. A genuine source failure must surface its own state. Synthetic fixtures stay on their explicit adapter.
- [ ] Replay segment boundaries and history against the independent PE/DE/QR evidence, including partial intervals and revision conflicts. Confirm historical decisions remain immutable.
- [ ] Verify the MCX session calendar through T−5 and T−4 to T0 and keep the NYMEX mapping separate. Retain the fail-closed expiry gate until accepted calendar and specification inputs are available.
- [ ] Record the source manifest, commit, result counts and outstanding approvals. Confirm genuine enrollment and predictive/actionable outputs remain disabled. Stop the isolated process to roll back. Preserve paper journal exports in the owner profile.

## Changed-file inventory

| Files | Scope |
| --- | --- |
| `components/IntegratedResearchTerminal.tsx`, `components/market-intelligence.css` | Integrated desk, chart, independent evidence panels and section navigation |
| `lib/research-terminal.ts`, `lib/research-terminal-fixtures.ts` | Canonical fixture history, exact-source sample checks and independent status |
| `proxy.ts`, `lib/research-preview.ts`, `app/layout.tsx`, `components/TerminalLayout.tsx`, `.env.example` | Owner-gated isolated preview runtime and navigation |
| `scripts/pe-sprint-001/browser.cjs`, `scripts/pe-sprint-001/isolated-browser.cjs`, `tests/research-terminal.test.ts` | Browser and fixture verification |
| `docs/DEVELOPMENT_LOG.md`, `docs/PE_INTEGRATED_SPRINT_001.md` | Development and UAT handoff |
