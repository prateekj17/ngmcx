"""Apply a dated, hash-pinned official MCX CSV supplement to audited input JSON."""
import argparse
import csv
import hashlib
import json
import math
from datetime import datetime
from pathlib import Path

COLUMNS = ("Open", "High", "Low", "Close", "Volume(Lots)", "Open Interest(Lots)")


def supplement(original, source, day, expected_hash):
    digest = hashlib.sha256(source.read_bytes()).hexdigest()
    if digest != expected_hash:
        raise ValueError("MCX source digest mismatch")
    rows = {(r["symbol"], r["expiry"], r["day"]): r for r in original["rows"]}
    if len(rows) != len(original["rows"]):
        raise ValueError("Duplicate audited keys")
    added, matches, scanned = [], [], set()
    with source.open(encoding="utf-8-sig", newline="") as stream:
        for record in csv.DictReader(stream):
            date = datetime.strptime(record["Date"], "%d %b %Y").date().isoformat()
            if date != day:
                raise ValueError("Unexpected bhavcopy session")
            symbol = record["Symbol"].strip()
            if record["Instrument Name"].strip() != "FUTCOM" or symbol not in ("NATURALGAS", "NATGASMINI"):
                continue
            expiry = datetime.strptime(record["Expiry Date"], "%d%b%Y").date().isoformat()
            key = (symbol, expiry, date)
            if key in scanned or expiry < date:
                raise ValueError(f"Unexpected contract identity {key}")
            scanned.add(key)
            values = {col:float(record[col].strip()) if record[col].strip() not in ("","-") else None
                      for col in COLUMNS}
            if any(v is not None and (not math.isfinite(v) or v < 0) for v in values.values()):
                raise ValueError(f"Invalid values {key}")
            volume, oi = values["Volume(Lots)"], values["Open Interest(Lots)"]
            if volume is None or oi is None or not volume.is_integer() or not oi.is_integer():
                raise ValueError(f"Invalid volume or open interest {key}")
            values["execution_flag"] = "UNVERIFIED_EXECUTION"
            if key in rows:
                # Untraded OHLC placeholders may be empty or zero in equivalent exports.
                def normalized(data):
                    return {col:(data[col] or 0 if volume == 0 and col in COLUMNS[:3] else data[col])
                            for col in COLUMNS}
                if normalized(values) != normalized(rows[key]["record"]):
                    raise ValueError(f"Conflicting audited observation {key}")
                matches.append(key)
            else:
                rows[key] = dict(symbol=symbol, expiry=expiry, day=date, record=values)
                added.append(rows[key])
    if not added or not scanned:
        raise ValueError("No reconciliation rows")
    return {**original, "rows":[rows[key] for key in sorted(rows)], "count":len(rows),
            "supplement":{"day":day,"sha256":digest,"added":len(added),"matched":len(matches),
                          "source":"https://www.mcxindia.com/market-data/bhavcopy"}}, added


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("audited",type=Path)
    parser.add_argument("source",type=Path)
    parser.add_argument("day")
    parser.add_argument("sha256")
    parser.add_argument("--evidence",type=Path)
    args = parser.parse_args()
    original = json.loads(args.audited.read_text())
    updated, added = supplement(original,args.source,args.day,args.sha256)
    if args.evidence:
        args.evidence.write_text(json.dumps({**updated["supplement"],"records":added},indent=2)+"\n")
    print(json.dumps(updated,allow_nan=False))
