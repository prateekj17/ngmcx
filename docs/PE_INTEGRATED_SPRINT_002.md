# FALCON NG · PE Integrated Sprint 002

Baseline `b2a28164a374323414d6b51762d71cf06fc09665`. DE handoff ZIP SHA-256 `f9af582eae543d8f0b733267220665da731bcc97bc235e6c89c688e4d070a78e`. QR input and expected-output seals are preserved with their replay tool under `docs/evidence/qr-sprint-001`.

## Synthetic integration

`/integrated-research` reads the pinned DE catalogue and native one-minute tape via an owner-authenticated API. The selected exact ID resets its opaque cursor and begins at cutoff one. Each refresh advances one of four fixed synthetic cutoffs, requests at most eight pages of 48 events, and commits the snapshot and tape together. Read failures retain a visibly identified prior cutoff and support retry. Contract and epoch mismatches, non-monotonic batches, out-of-cutoff commit evidence and invalid responses fail closed.

The four field cards read their states and clocks independently. Stale values are labeled at the queried cutoff, and observed zero volume remains visible. Sparse candles retain time gaps. Conflicting values for one native interval are withheld as unresolved. Available historical candles stay inspectable after the snapshot becomes stale. The cutoff, watermark, trusted receipt, commit time, capture ID and integrity references are displayed. The isolation profile grants access only to the synthetic API and explicitly allowed research views.

Thirty-minute and daily chart interfaces require joint ratification of aggregation, calendar and revision rules. The DE catalogue supplies fixture maturity months. Paper Navigator continues to use its existing manual paper date and accounting model, and offers partial booking, a manual protection note and a full residual exit. The app contains no bridge from those fixture months to executable or effective contract terms.

Strategy Lab displays sealed expected lifecycle outcomes from the 128-case QR packet. Its reference replay and retry/arrival checks concern normalized synthetic evidence. Scientific qualification, raw-market parity, genuine enrollment and action gates remain pending.

## Local launch and reproducibility

```bash
npm ci
gzip -dc integrations/de-local-0.1.0/weekend.sqlite.gz > integrations/de-local-0.1.0/weekend.sqlite
(cd integrations/de-local-0.1.0 && sha256sum -c FIXTURE_SHA256SUMS.txt)
npm run build
read -rsp 'Preview owner password: ' FALCON_OWNER_PASSWORD
export FALCON_OWNER_PASSWORD
FALCON_SYNTHETIC_PREVIEW=1 FALCON_DE_ADAPTER_RUNTIME=python npm run start -- --hostname 127.0.0.1 --port 49363
```

The login is `owner`. Choose a unique password of at least 24 characters. The Python transport invokes the original verified DE bridge on each page. Vercel uses the labeled recorded transport and does not require Python or a SQLite write. The build-time recording can be reproduced by running `python3 integrations/de-local-0.1.0/export_preview.py` after verifying the fixture. The Sprint 001 terminal remains accessible under `/integrated-research/sprint-001`.

`scripts/pe-sprint-002/parity.cjs` compares every served stage and page against the actual local Python transport. The browser suite uses an additional temporary synthetic SQLite copy to demonstrate that an alternate adapter input changes the price, volume, depth and inspected candle in the app. Only the sealed original fixture is eligible for the local preview endpoint. Neither transport can connect to a collector or genuine store.
