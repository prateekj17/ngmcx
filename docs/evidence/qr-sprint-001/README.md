# FALCON NG · QR Integrated Development Sprint 001

**4 December 2026 IST · Isolated synthetic research · QR-I02 remains open**

This packet contains 128 proposed normalized lifecycle fixtures (eight parent aliases × two directions × eight outcomes), sealed expected outcomes and a standalone reference replay. The fixture authoring script uses the published specifications and does not import the frozen engine or copy its fixture outputs. The replay is a separate implementation written in the same sprint. An independent reviewer still needs to author or ratify the raw-tape evidence and run it against the pinned PE and DE implementation. The current count measures lifecycle coverage. Raw-to-feature and production parity remain outstanding.

## Evidence and reproduction

Run `sha256sum -c SEALED.sha256` and `python3 replay.py` using Python 3.10 or later. The manifest was written before the reference replay ran. A SHA-256 seal detects subsequent byte changes and needs a separately retained trusted digest for reviewer custody. The replay log records 128/128 matches, plus one arrival-order reversal and one exact retransmit per case. The inherited engine and baseline archives were left unchanged. Their earlier test results are recorded in the freeze record and were outside this run.

The normalized profile deliberately supplies prequalified intent parameters. All prices are integer fixture ticks around 100, in a fictitious namespace. The quote rows are single executable-side projections, shaped as ID, relative trusted-receipt milliseconds, price, sequence and lots. Marks are typed trade or close observations. Entry decision is at 1000 ms, quote latency is 10 ms, and the entry and exit quote windows are 10–40 ms inclusive. This profile counts the abstract hold from entry fill. Exit clocks, stop levels, target distance, fee of 3 synthetic currency units and multiplier of 10 are fixture assumptions. Validation against approved parent-specific clocks, price levels and full bid/ask data is a later step.

| Outcome per parent and direction | Predeclared assertion |
|---|---|
| Target | One entry and one exit, gross +40 and net +37 fixture currency. |
| Stop | One entry and one exit, gross −20 or −40 according to the fixture stop, less 3 fees. |
| Invalidation | Trade or completed close triggers the appropriate type. For coincident structural protection, assert STOP. |
| No fill | Quote one millisecond beyond entry window. No fill or exposure claim. |
| Time | Fill on the eligible quote at expiration plus latency. Gross zero, net −3. |
| Incomplete | Entry is unavailable even though a quote exists. |
| Adverse cost | Quote gaps two ticks through the stop. Apply one extra adverse tick on each leg plus fees. Net −63 or −83. |
| Conflict | Competing stop and target observations share source sequence and receipt. Exit and net are null, residual is one lot. |

## Independent raw-tape authoring worksheet

Repeat the eight outcome paths for each direction. Build exact 1m constituent rows, then derive expected completed 5m features on paper or with a second calculation. Use distinct case namespaces. Supply full identity, distinct clocks, authoritative order, chosen and inspected IDs, exact feature values and reason codes. Specify whether closed/available/received/committed equality qualifies under the reviewed policy. Seal inputs and expected outputs alongside parent version, cost version, calendar, schema and exact candidate SHA before opening candidate results.

| Parent alias | Hand-author the qualifying tape and the discriminating case |
|---|---|
| ORB | Six complete opening 5m bars. Include prior close, edge-plus-tick equality and strict first crossing. Reject a repeat. Supply trade at the frozen opening edge for invalidation. |
| Momentum | Seven prior closes, separately calculated ATR20 and exact six-bar return conversion, prior range and midpoint. Exclude trigger bar from reference. Include equality and a close invalidating the midpoint. |
| Pullback | Trace EMA12 and EMA26 through warmup and true trade VWAP through prior close. Supply setup touch and next completed confirmation. Include an interrupted confirmation window and stop at setup extremum. |
| Compression | Separate prior 6 and preceding 20 true ranges. Show exact 0.75 equality and immediately above. Supply frozen range breakout and a completed close returning inside. |
| Reversion | Trade VWAP and 20 prior point-in-time deviations, first entry back inside the band, setup extremum, and entry-known VWAP. Add independent event and high-volatility blocks. Resolve exact band equality with reviewer. |
| Rejection | Prior completed session and prior 20-bar alternatives with competing levels. Assert prior-session priority, probe/reclaim, quartile and probe-extremum protection. |
| OI/volume | Qualify the frozen underlying parent first. This packet uses ORB to exercise inherited invalidation. Supply comparable same-clock sessions and positive point-in-time released ΔOI. Probe percentile equality, wrong expiry and ambiguous roll. |
| EIA | Original release and pre-release consensus, distinct release/receipt clocks, complete directional response and delayed 5m and 15m cases. Use release midpoint and probe missing consensus and late revisions. |

Cross-cutting raw cases still due include wrong instrument and late multiplier (A), off-grid segments, zero-volume and partial tails (B), malformed competitors and reviewed resolution (C), post-cutoff commit and unknown trusted receipt (D), failed commit/restart (E), cross-epoch ambiguity and immutable earlier digests (F), partial closure and claims recovery (G), holidays, expiry band and DST (H), independent eligibility failures (I), and rights per environment and use (J). For reviewed cases, publish exact observation and expected-output hashes plus reasoned adjudication. Keep the initial expectations when discrepancies arise. A convention amendment requires an explicit revision and a new sealed run.

## PE and DE integration mapping

| Approved interface | PE integration target | DE and QR input or assertion |
|---|---|---|
| UDC-001/010 Contract Registry and Cross-Exchange Expiry | Show exact product, named expiry and mapping readiness. | DE supplies date-effective identity, session, tick, multiplier and authority. QR evaluates T−5 closure and T−4 through T0 restriction under the approved calendar. |
| UDC-002/003 Observation and Candle | Display completeness, parity and consumer readiness independently. Keep legacy grids. | DE supplies original receipt, durable commit, expected slots, revision and source order. QR checks as-of eligibility and segment-open aggregation. |
| UDC-004 Feature | Render versioned feature evidence, lineage and reasoned unavailability. | QR supplies frozen formulas and parameters. Chart overlays such as descriptive EMA or candle VWAP have separate provenance. |
| UDC-005 Intent | Render synthetic decision ID, cutoff and readiness. | QR asserts immutable decision digest, full lineage and null action where gated. |
| UDC-006 Execution | Show observed lifecycle, execution provenance, and unresolved leg with null fill. | DE supplies quote and sequence namespace. QR asserts side, friction, pending state and residual position. |
| UDC-007/008 Ledger and Position | Append-only event journal and verified exposure projection. | Use idempotency, conflict handling, linked corrections and transactional residual claims. |
| UDC-009 Risk Decision | Display scientific, data, margin, risk, expiry and rights gates. | Dependent readiness fails closed while existing exposure remains visible. |

PE can continue descriptive charts, contract selection, provenance and readiness states. DE can continue isolated adapter and calendar fixtures. For acceptance, pin the current PE, DE and QR candidates jointly, capture an identical normalized replay projection and verify it against independently sealed raw expectations. This packet is the handoff for that coordination. PE and DE concurrence remains pending.

## Research comparisons carried forward

| Protocol | Controlled comparison and evidence to collect |
|---|---|
| Q01 Multi-timeframe momentum | Compare frozen parent with one completed daily, 60m, 15m, 10m or 1m condition at a time, then one locked stack. Report delay, discarded intents, added entry cost and remaining movement on the same scheduled opportunities. |
| Q02 Pullback and reversal | Compare original break with first eligible retest within three 5m bars. Record depth, recovery time and censored recoveries. An opposite parent needs fresh independent qualification after verified flat and a separate cost. |
| Q03 Capture and extension | Compare 1-point and 2-point gross capture against frozen exit on common entries. Track net capture and missed extension separately. A partial booking arm is a proposal pending approval, with whole lots, verified partial fills and residual exposure. |
| Q04 Profit protection and exit | Compare frozen exits to ATR, half-hold time, post-1R two-adverse-bar exit and separately versioned trailing policy. Measure giveback, adverse gap and unresolved closures. Test alternative rules one at a time with common fills. |
| Movement persistence | Scheduled nonoverlapping anchors, symmetric first passage, remaining displacement, time on initiating side and directional efficiency. Keep ambiguous, missing and censored outcomes in denominators. Cluster by session or event. |

Synthetic partial-booking arithmetic for review. Two fixture lots enter at 100, one verified lot exits at 102, and one later exits at 104. At 10 currency per tick-lot, portfolio gross is 60. Net subtracts independently allocated entry costs and both exit costs. With the final exit unresolved, residual remains one lot and aggregate realized-plus-terminal net stays null. This evaluates accounting semantics only. The packet contains no genuine comparisons or outcome estimates.

## Remaining qualification gates

1. Close QR-I02 with independent raw observations and reproducible expected feature, intent, execution and ledger results for all eight families. Resolve feature seeds, percentile interpolation, VWAP/SD, EIA delay anchoring and event/tie precedence before the acceptance run.
2. Record QR-I03/04 concurrence and test exact PE/DE pins, full A–J cases, canonical bytes across runtimes and durable append/replay behavior. Retain the frozen regression results and resolve every unexpected discrepancy.
3. Establish source rights, authoritative sequence and clocks, reviewed metadata and venue calendars, reconciled historical quality and executable bid/ask data, costs and risk controls. Keep FRR and collector acceptance under their separate authority.
4. Before any genuine enrollment, obtain separate approval for economic minimum effect, dependence-aware power, coverage and quality floors, locked chronological partitions, experiment family, and prospective stop date. Synthetic acceptance does not qualify predictive activation or establish profitability.

Sources pinned for this packet
- [QRI-005A freeze record](https://chatgpt.com/library?file_id=libfile_520a870e7a148191a9fdfea18103ada4&account_id=personal)
- [QRI-005A independent fixture handoff](https://chatgpt.com/library?file_id=libfile_77d4ca9a76688191805ab117770a913d&account_id=personal)
- [QRI-003 readiness](https://chatgpt.com/library?file_id=libfile_9bd8e838dc0881918055f5ecfea17032&account_id=personal)
- [QRI-001 research protocol](https://chatgpt.com/library?file_id=libfile_eefe51dcbc248191b91a63c72846bf63&account_id=personal)
- [PL-002 Quant technical decision](https://chatgpt.com/library?file_id=libfile_67de55187b2481918103d6b58d81fa02&account_id=personal) and [PE technical decision](https://chatgpt.com/library?file_id=libfile_d4131da55b34819184852d790ed72d2c&account_id=personal)

**NO TRADE — EDGE INSUFFICIENT**
