"""Convert the existing audited MCX CSV into G02's input shape without net access."""
import csv
import hashlib
import json
import re
import sys
from datetime import date
from pathlib import Path

NUMERIC = ("Open", "High", "Low", "Close", "Volume(Lots)", "Open Interest(Lots)")


def audit(path):
    entries = {}
    duplicates = 0
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            symbol, day, expiry = (row[col] for col in ("Symbol", "day", "expiry"))
            if symbol not in ("NATURALGAS", "NATGASMINI") or row["Instrument Name"] != "FUTCOM":
                raise ValueError("Unexpected instrument")
            if date.fromisoformat(day) > date.fromisoformat(expiry):
                raise ValueError("Observation after expiry")
            if not re.fullmatch(r"[0-9a-f]{64}", row["sha256"]):
                raise ValueError("Missing source hash")
            metrics = {col: float(row[col]) if row[col] else None for col in NUMERIC}
            metrics["execution_flag"] = "UNVERIFIED_EXECUTION"
            key = (symbol, expiry, day)
            if key in entries:
                if entries[key]["record"] != metrics:
                    raise ValueError(f"Conflicting observation {key}")
                duplicates += 1
                continue
            entries[key] = dict(symbol=symbol, day=day, expiry=expiry, record=metrics)
    if not entries:
        raise ValueError("No observations")
    rows = [entries[key] for key in sorted(entries)]
    return dict(rows=rows, duplicates=duplicates, count=len(rows),
                sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                start=min(row["day"] for row in rows), end=max(row["day"] for row in rows))


if __name__ == "__main__":
    print(json.dumps(audit(Path(sys.argv[1])), allow_nan=False))
