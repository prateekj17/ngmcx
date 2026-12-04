# PE-SPRINT-003 · Integrated Research Terminal

Accepted parent `d631bd1446bb152795f129e65f3da9a29ffc2e2c` · Isolated synthetic preview

```mermaid
flowchart TD
    A["Shared contract selector"] --> B["Exact fixture catalog"]
    B --> C["Provisional adapter"]
    C --> D["Point-in-time evidence view"]
    D --> E["360, Radar and Lab"]
    D --> F["Guardian"]
    F --> G["Precision and Navigator previews"]
    D --> H["Connect internal previews"]
```

## Interfaces and boundaries

| Interface | Version and responsibility |
| --- | --- |
| Adapter and catalog | `terminal.mock.v1` and `synthetic-contract.v1`. Explicit product and expiry resolve exactly one instrument. Identity, session bounds, source, tick and lot multiplier must all match. No fallback contract is chosen. |
| Data observations | `de-observation.mock.v1`. Visible clocks require event ≤ availability ≤ receipt ≤ cutoff. Fixture-accepted and quarantined observations remain distinct. Quarantined observations do not advance even the accepted fixture receipt. Qualified freshness is unavailable. |
| Canonical candles | `canonical-candle.mock.v1`. Preserve 1, 5, 10, 15 and 60-minute reviewed-session slots and fixture completeness/revision states. Complete rows require visible contributors. This preview consumes fixture states and performs no native-versus-derived or revision precedence reconciliation. |
| Quant | `quant-feature.mock.v1`, `quant-intent.mock.v1` and `quant-execution.mock.v1`. Keep decision cutoff, exact scope, evidence clocks, source lineage and parent separate from later lifecycle records. Feature contributors must be visible by decision cutoff. No scientific feature is calculated or promoted. |
| Ledger | `research-ledger.mock.v1`. Keep original records and correction references. Replay uses recorded time then ID. Identical repeated rows are idempotent. Conflicting versions of a repeated ID are withheld. This demonstrator uses immutable fixtures and has no durable research-ledger service or accepted production supersession policy. |
| Guardian and Connect | Guardian reports evidence, qualification, expiry, event, exposure, maximum loss and intent gates with null action. Optional policy fields are inactive. Connect formats internal previews from fixture evidence and explicit scenario selection. |
| Paper journal | Existing Navigator persists manual records and corrections and provides tested export and restore. The integrated preview shares its product and expiry selector. It has no journal writes. |

The synthetic fixtures in this branch are Product-authored. Quant reproduction counts shown in Lab are reported results from the QRI-005 handoff. The known divergent future-quote duplicate-decision defect is displayed as an open dependency. Contract parameters in mocks provide isolation examples only. No authoritative contract specification, risk limit or event window is assumed.

## Dependencies and traceability

| Sprint scope | Component | Remaining acceptance |
| --- | --- | --- |
| Shared contracts and exact context | `lib/research-terminal.ts`, shared `ResearchContractProvider` | Joint DE/PE/QR acceptance of contract authority, clock placement, interval state precedence and revision policy |
| 360 and Radar | `/integrated-research`, descriptive coverage, direction and watchlist | Qualified market intake, cross-timeframe completeness and separately approved scientific momentum |
| Precision and Navigator | Fixture scenario selector and manual journal link | Joint contract and independently accepted intent and action policy |
| Guardian | Central nullable action and reasons | Founder-approved policy and controlled integration acceptance |
| Lab | Eight frozen parent entries and research evidence dependencies | Independent author fixtures, raw-to-exit parity, accepted scientific conventions and historical/prospective enrollment |
| Connect | Internal preview derived from fixture events | External authorization and delivery acceptance, if separately approved |

## Provisional founder traceability

FD-001–FD-010 labels below follow the QRI-005 working crosswalk. FD-011 follows the cross-exchange expiry topic named in the DE freeze handoff. Product Leadership's authoritative FDR v1.1 has yet to be supplied. Review the mapping against that register before sign-off.

| Decision | Existing Product capability | Missing or gated |
| --- | --- | --- |
| FD-001 · Selective intraday opportunities | Radar coverage, research watchlist and Guardian abstention. | Qualified opportunity detection, coverage denominator and measured abstention. |
| FD-002 · Separate intraday and positional intelligence | Scanner horizon views and integrated descriptive intraday and 60m context. | Independently validated positional inputs, timing, state and outcomes. |
| FD-003 · Dynamic partial/full profit booking | Paper Navigator supports partial and full simulated exits. Integrated states are display-only. | Approved dynamic exit policy, side-specific execution evidence and independent testing. |
| FD-004 · Hold while thesis is intact | Manual thesis assessment and synthetic HOLD preview. | Evidence-age, horizon and review policy for qualified HOLD. |
| FD-005 · Invalidation and capital protection | Guardian no-trade default, risk controls and manual invalidation entry. | Genuine exposure, margin, stop-gap behavior and approved loss policy. |
| FD-006 · Exact contract choice for both horizons | Explicit Standard/Mini expiry selection and full synthetic identity binding. | Reviewed lifecycle, liquidity, costs and separate qualified horizon policies. |
| FD-007 · Strict no rollover | Shared selector requires explicit expiry. No silent fallback in the integrated view. | Genuine expiry-close fixtures and accepted new-intent lifecycle after remapping. |
| FD-008 · Proposed expiry exclusion | Guardian exposes an unavailable expiry gate. | Authoritative calendar and approved session-counting convention. Exclusion window is inactive. |
| FD-009 · Event-aware WAIT and confirmation | Market event context, synthetic WAIT preview and Guardian caution gate. | Accepted event vintages, embargo/confirmation policy and post-event evidence. |
| FD-010 · Clear decision instructions | Exact fixture context, labelled scenario preview and explicit NO TRADE decision. | Independently qualified action policy and actionable instruction evidence. |
| FD-011 · Cross-exchange expiry intelligence | Contract metadata and reference lookup can express an explicit MCX-to-NYMEX link. Product displays matched-futures qualification as pending. | Approved date-effective exchange/provider mapping, listing and last-tradable clocks, named-expiry evidence and independently accepted expiry policy. |

The accepted QRI-005A v0.1.1-review freeze closes QR-I01 within its tested synthetic scope. QR-I02–QR-I05 remain open. The provisional Product envelopes still require joint technical contract acceptance before genuine integration.

[QRI-005 working founder crosswalk](https://chatgpt.com/library?file_id=libfile_b3e0b0a9250c81918bfaad897336b3d0&account_id=personal) · [DE freeze handoff](https://chatgpt.com/library?file_id=libfile_2a9d84f28ad08191899883fc406721df&account_id=personal) · [QRI-005A freeze record](https://chatgpt.com/library?file_id=libfile_1eae517de53481919a0141f8ba548062&account_id=personal) · [Joint technical contract proposal](https://chatgpt.com/library?file_id=libfile_7d1dbd50889881919578ba7950b52c97&account_id=personal)

Baseline references include the [QRI-005 interface and acceptance handoff](https://chatgpt.com/library?file_id=libfile_8ab18a183c6081918e4822a5c7502f4e&account_id=personal) and [PE-SPRINT-002A verification](https://chatgpt.com/library?file_id=libfile_848f045660b48191944e8156ae75490a&account_id=personal).

## Local preview and rollback

Navigate to `/integrated-research` in the existing owner-only local app. The automated preview harness supplies local fixture authentication and captures the desktop and mobile views. Build and run the inherited Node, FRR-04 replay and Chromium suites, plus the new terminal isolation fixtures. Roll back by stopping the isolated preview and running the verified parent in a separate checkout. There is no migration. Paper records remain in the existing browser profile.
