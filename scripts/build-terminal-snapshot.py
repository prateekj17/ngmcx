"""Build a bounded, traceable chart snapshot from reconciled MCX research input."""
import json
import math
import sys
from collections import defaultdict
from pathlib import Path


def snapshot(source):
    groups = defaultdict(list)
    cutoff = source["end"]
    for row in source["rows"]:
        symbol, expiry, day = (row[k] for k in ("symbol", "expiry", "day"))
        if symbol not in ("NATURALGAS", "NATGASMINI") or expiry <= cutoff or day >= expiry:
            continue
        prices = [row["record"].get(key) for key in ("Open", "High", "Low", "Close")]
        volume = row["record"].get("Volume(Lots)")
        if not all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in [*prices, volume]):
            continue
        opening, high, low, close = prices
        if low <= min(opening, close) <= max(opening, close) <= high:
            groups[symbol, expiry].append([day, *prices, volume])
    contracts = []
    for symbol in ("NATURALGAS", "NATGASMINI"):
        for (product, expiry), bars in sorted(groups.items()):
            if product == symbol:
                contracts.append(dict(symbol=symbol, expiry=expiry, bars=sorted(bars)[-60:]))
    if not contracts:
        raise ValueError("No eligible archived contracts")
    return dict(through=cutoff, originalSha256=source["sha256"],
                supplementSha256=source["supplement"]["sha256"], contracts=contracts)


if __name__ == "__main__":
    print(json.dumps(snapshot(json.loads(Path(sys.argv[1]).read_text())), separators=(",", ":")))
