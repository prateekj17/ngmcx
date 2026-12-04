# FALCON NG local synthetic adapter 0.1.0

Weekend UAT uses four fabricated December 2026 and January 2027 Standard and Mini contracts. The sealed SQLite database contains 1,200 observations. Verify the ZIP checksum through an independent handoff before trusting its bundled fixture checksum. The adapter reads and verifies fixture bytes before opening a query-only in-memory SQLite connection. The fixture generator and adapter require Python 3.11+ with SQLite deserialize support.

## Local integration

From this folder, run `python -m unittest -v` and `python benchmark.py`. Call `python read_fixture.py` as a local subprocess and send one JSON request on stdin. Read one JSON response on stdout. The bridge opens the bundled fixture only. Use the direct Python Adapter API to retain the verified image across multiple reads in a persistent local service. The benchmark uses that API and excludes subprocess startup and fixture hash verification.

Request the contract list with `{"operation":"contracts"}`. Bind PE's selector to the returned exact IDs. An example read follows.

```json
{"operation":"read","contract":"SYNTH:MCX:NATURALGAS:2026-12","cutoff_ms":1796364120020,"start_ms":1796364000000,"end_ms":1796384000000,"stale_after_ms":60000,"limit":100}
```

- Render the SYNTHETIC banner and keep actionable controls disabled. A missing snapshot yields UNAVAILABLE. Unknown contracts and invalid requests exit with code 2. Surface errors and their withheld action.
- Use `snapshot.fields` for price, volume, OI and depth. Render availability and staleness per field. Zero volume is an observed value. A stale field retains its last value and source clock for display. The response's event-level state does not summarize the field-level states.
- Plot CANDLE_1M changes only for the selected exact contract. Deduplicate by store epoch and batch. Treat fabricated clocks, candle payloads and source IDs as UAT values. Volume and price values are decimal strings.
- Preserve `source`, `capture_id`, `raw_sha256`, `event_ms`, `availability_ms`, `receipt_ms`, `committed_ms` and the response watermark in provenance displays. The fixture models monotonic admission and a trusted synthetic commit observation. The digest is an integrity reference for a generated evidence record. This adapter does not certify provider clocks, native candle parity, recovery or revision authority.
- While `has_more` is true, send the returned cursor with the same cutoff and query window. On an incremental refresh, reuse the final cursor and advance the cutoff. Reset the cursor when changing contract, window or fixture. The snapshot is independent of the change window. Pages cap at 500 events and use half-open event bounds. Use the returned cursor as opaque state.
- Treat the stale threshold in the example as a UAT parameter. A PE consumer test should exercise both OI and depth labels, cursor reset, commit cutoff equality and all four contracts. PE wiring is pending.

The 14 inherited corrective-kit tests and six adapter tests ran on Linux. The attached timings characterize the local read API on this fixture. Native Windows acceptance, genuine source rights, exact provider identities and production connection readiness require separate evidence.
