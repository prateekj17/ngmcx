"""Replay the proposed normalized lifecycle profile, independently of author.py."""
import hashlib
import itertools
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def replay(case):
    result = dict(id=case["id"], entry=None, entry_price=None, exit=None,
                  exit_price=None, trigger="UNAVAILABLE", residual=0,
                  net_fixture_currency=None)
    if not case["complete"]:
        return result

    quotes = sorted({tuple(row) for row in case["quotes"]}, key=lambda row: (row[1], row[3]))
    entries = [row for row in quotes if 1010 <= row[1] <= 1040 and row[4] >= 1]
    if not entries:
        return result | {"trigger": "NO_FILL"}

    entry_id, entry_at, entry_mark, _, _ = entries[0]
    side = case["side"]
    slip = case["slip"]
    entry_price = entry_mark + side * slip
    result.update(entry=entry_id, entry_price=entry_price, residual=1)
    expiration = entry_at + case["hold_ms"]
    events = [(expiration, "TIME")]
    for (at, _), batch in itertools.groupby(
            (q for q in quotes if entry_at < q[1] <= expiration),
            key=lambda row: (row[1], row[3])):
        batch = list(batch)
        if len(batch) > 1:
            events.append((at, "UNRESOLVED_EXIT"))
            continue
        price = batch[0][2]
        if side * (price - case["stop"]) <= 0:
            events.append((at, "STOP"))
        if side * (price - case["target"]) >= 0:
            events.append((at, "TARGET"))
    for kind, at, price in case["marks"]:
        if (entry_at < at <= expiration and kind == case["mode"]
                and side * (price - case["invalid"]) <= 0):
            events.append((at, "INVALIDATION"))
    precedence = ["UNRESOLVED_EXIT", "STOP", "INVALIDATION", "TARGET", "TIME"]
    at, trigger = min(events, key=lambda event: (event[0], precedence.index(event[1])))
    result["trigger"] = trigger
    if trigger == "UNRESOLVED_EXIT":
        return result
    exits = [row for row in quotes if at + 10 <= row[1] <= at + 40 and row[4] >= 1]
    if not exits or sum((row[1], row[3]) == (exits[0][1], exits[0][3]) for row in exits) > 1:
        return result | {"trigger": "UNRESOLVED_EXIT"}
    price = exits[0][2] - side * slip
    return result | dict(exit=exits[0][0], exit_price=price, residual=0,
                         net_fixture_currency=side*(price-entry_price)*10-3)

def main():
    for line in (ROOT / "SEALED.sha256").read_text().splitlines():
        digest, name = line.split()
        if hashlib.sha256((ROOT / name).read_bytes()).hexdigest() != digest:
            raise SystemExit(f"Seal mismatch for {name}")
    cases = json.loads((ROOT / "inputs.json").read_text())
    expected = json.loads((ROOT / "expected.json").read_text())
    if len(cases) != 128 or len({row["id"] for row in cases}) != 128:
        raise SystemExit("Coverage mismatch")
    actual = list(map(replay, cases))
    if actual != expected:
        raise SystemExit("First mismatch: " + str(next((a, e) for a, e in zip(actual, expected) if a != e)))
    print("Sealed normalized lifecycle replay: 128/128 match")
    for case, result in zip(cases, expected, strict=True):
        quotes = case["quotes"]
        assert replay(case | {"quotes": quotes[::-1]}) == result, case["id"]
        assert replay(case | {"quotes": quotes + quotes}) == result, case["id"]
    print("Cross-cutting transformations: 128 arrival permutations + 128 exact retries match")

if __name__ == "__main__":
    main()
