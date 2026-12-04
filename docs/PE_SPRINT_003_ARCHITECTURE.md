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
| Precision and Navigator | Fixture scenario selector and manual journal link | QRI-005A and independently accepted intent and action policy |
| Guardian | Central nullable action and reasons | Founder-approved policy and controlled integration acceptance |
| Lab | Eight frozen parent entries and research evidence dependencies | Independent author fixtures, raw-to-exit parity, accepted scientific conventions and historical/prospective enrollment |
| Connect | Internal preview derived from fixture events | External authorization and delivery acceptance, if separately approved |

| Reserved register entries | Traceability state |
| --- | --- |
| FD-001, FD-002, FD-003, FD-004, FD-005 | Reserved for Product Leadership's authoritative register |
| FD-006, FD-007, FD-008, FD-009, FD-010 | Reserved for Product Leadership's authoritative register |

Baseline references include the [QRI-005 interface and acceptance handoff](https://chatgpt.com/library?file_id=libfile_8ab18a183c6081918e4822a5c7502f4e&account_id=personal) and [PE-SPRINT-002A verification](https://chatgpt.com/library?file_id=libfile_848f045660b48191944e8156ae75490a&account_id=personal).

## Local preview and rollback

Navigate to `/integrated-research` in the existing owner-only local app. The automated preview harness supplies local fixture authentication and captures the desktop and mobile views. Build and run the inherited Node, FRR-04 replay and Chromium suites, plus the new terminal isolation fixtures. Roll back by stopping the isolated preview and running the verified parent in a separate checkout. There is no migration. Paper records remain in the existing browser profile.
