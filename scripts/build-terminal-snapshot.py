"""Build a bounded, traceable chart snapshot from reconciled MCX research input."""
import json
import math
import sys
import re
from datetime import date
from collections import defaultdict
from pathlib import Path


def checked_date(value):
    if not isinstance(value,str) or date.fromisoformat(value).isoformat()!=value:
        raise ValueError("Invalid ISO archive date")
    return value


def snapshot(source):
    groups = defaultdict(list)
    cutoff = checked_date(source["end"])
    supplement = source["supplement"]
    if any(not isinstance(value,str) or not re.fullmatch(r"[a-f0-9]{64}",value)
           for value in (source["sha256"],supplement["sha256"])):
        raise ValueError("Invalid source fingerprint")
    if checked_date(supplement["day"])>cutoff:
        raise ValueError("Supplement after archive cutoff")
    seen=set()
    latest=""
    for row in source["rows"]:
        symbol, expiry, day = (row[k] for k in ("symbol", "expiry", "day"))
        checked_date(day)
        checked_date(expiry)
        key=(symbol,expiry,day)
        if key in seen or day>cutoff or day>expiry or symbol not in ("NATURALGAS","NATGASMINI"):
            raise ValueError("Duplicate or invalid archive observation")
        seen.add(key)
        latest=max(latest,day)
        if expiry <= cutoff or day >= expiry:
            continue
        prices = [row["record"].get(key) for key in ("Open", "High", "Low", "Close")]
        volume = row["record"].get("Volume(Lots)")
        if not all(isinstance(v, (int, float)) and math.isfinite(v) and v > 0 for v in [*prices, volume]):
            continue
        opening, high, low, close = prices
        if not float(volume).is_integer():
            raise ValueError("Volume must be whole lots")
        if low <= min(opening, close) <= max(opening, close) <= high:
            groups[symbol, expiry].append([day, *prices, volume])
    if latest!=cutoff:
        raise ValueError("Cutoff does not match latest observation")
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
