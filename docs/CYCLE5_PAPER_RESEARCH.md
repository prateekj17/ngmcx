# Frozen, source-pinned paper research

The prospective runner accepts an enrollment policy, calendar/contract manifest and market-evidence file. Keep the independently reviewed SHA-256 values with the research record. Publish the policy and calendar hash before the first signal session. Market evidence gets independent verification after it is available. A checksum binds bytes to an approved source record. It does not establish that a source or its historical completeness was reviewed.

```sh
npx tsc --strict --skipLibCheck --esModuleInterop --target ES2022 --module commonjs \
  --outDir /tmp/falcon-paper scripts/run-forward-validation.ts
node /tmp/falcon-paper/scripts/run-forward-validation.js <strategy> \
  policy.json <approved-policy-sha256> calendar.json <frozen-calendar-sha256> \
  market.json <reviewed-market-sha256>
```

- Policy records the frozen protocol commit, freeze timestamp, seed, funded starting capital and provenance, a one-lot rule, per-leg friction and provenance, first and last entry, and the frozen calendar hash.
- Calendar records its official derivation, contract identifiers, products, multipliers, expiry and pre-expiry cutoffs. It lists each verified exchange session and its expected available contracts, including warmup and four-session wind-down. Each market session must match that list exactly. A pending day must be recorded and corrected, never skipped. Missing input blocks the study.
- Market rows identify session and contract and retain sourced OHLC and volume. End-of-session marking and margin evidence are supplied separately. Daily SPAN reference prices do not stand in for fills or dated per-lot margin. Keep raw source records and hashes alongside the reviewed input.
- The replay enumerates fixed strategy signals for every enrolled next-session entry. Occupancy and expiry are rule-driven skips. Missing executable-day bar evidence or unresolved exits are explicit failure outcomes. Holding is up to five sessions including entry. Earlier exits can only be stop, target or the approved last pre-expiry close. The executable replay uses observed bar opens and closes where specified and modeled stop/target prices where triggered. These are paper orders. Keep any separately sourced actual fills in the diagnostic ledger and do not submit them to the qualification runner.
- Base, stressed and the always-long baseline consume the same independently reviewed calendar, sources, one-lot sizing and capital. Stressed results double the frozen per-leg cost. Cash is the funded initial balance. Enrollment duration excludes the wind-down. Schedules, input source authority and timestamp completeness require independent external review.
- At each approved observation checkpoint, preserve source bytes and hashes, validate session/contract coverage, and record the manifest and output hashes. Run after all required observations exist. The report is research-only even if numerical criteria are eventually met. This cycle does not activate an observation scheduler or claim a completed forward window.
