"""Read held forecast ZIPs without extracting or contacting a remote source."""
import collections
import hashlib
import io
import json
import math
import sys
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile


def forecast_audit(paths):
    groups = {"temperature": {}, "daily": {}}
    counts = collections.Counter()
    conflicts = {"temperature": set(), "daily": set()}
    uncompressed_bytes = 0

    def audit_zip(stream, depth=0):
        nonlocal uncompressed_bytes
        if depth > 3:
            raise ValueError("Unexpected archive nesting")
        with ZipFile(stream) as archive:
            counts["zip_files_read"] += 1
            for member in archive.infolist():
                name = member.filename.rsplit("/", 1)[-1]
                if not (name.endswith(".zip") or name in ("weather-temperatures.json", "weather-daily.json")):
                    continue
                uncompressed_bytes += member.file_size
                if uncompressed_bytes > 256 * 1024 * 1024:
                    raise ValueError("Archive exceeds audit expansion limit")
                raw = archive.read(member)
                if name.endswith(".zip"):
                    audit_zip(io.BytesIO(raw), depth + 1)
                    continue
                data = json.loads(raw)
                kind, target = ("temperature", "target_utc") if name.startswith("weather-temperatures") else ("daily", "target_day")
                rows = data if isinstance(data, list) else data.get("daily", [])
                if isinstance(data, dict):
                    counts["documented_gap_records"] += len(data.get("gaps", []))
                for row in rows:
                    try:
                        run = datetime.fromisoformat(row["run_utc"])
                        valid = datetime.fromisoformat(row[target])
                        if run.tzinfo is None or (target == "target_utc" and (valid.tzinfo is None or valid < run)):
                            raise ValueError("Invalid forecast times")
                        if kind == "temperature" and not math.isfinite(row["temperature_k"]):
                            raise ValueError("Invalid temperature")
                        key = (row["city"], run.isoformat(), row[target])
                    except (TypeError, KeyError, ValueError):
                        counts[f"{kind}_invalid"] += 1
                        continue
                    counts[f"{kind}_records"] += 1
                    existing = groups[kind].setdefault(key, row)
                    if existing != row:
                        conflicts[kind].add(key)

    sources = {}
    for path in paths:
        sources[path.name] = hashlib.sha256(path.read_bytes()).hexdigest()
        audit_zip(path)
    result = {}
    for kind, keyed in groups.items():
        keys = sorted(keyed)
        targets = sorted({key[2][:10] for key in keys})
        available = sum(isinstance(row.get("available_at"), str) and bool(row["available_at"]) for row in keyed.values())
        result[kind] = dict(keys=len(keys), cities=sorted({key[0] for key in keys}), target_days=len(targets),
                            first=targets[0] if targets else None, last=targets[-1] if targets else None,
                            conflicting_keys=len(conflicts[kind]), availability_labels=available,
                            unique_by_target_year=dict(collections.Counter(key[2][:4] for key in keys)))
    return dict(counts=dict(counts), sources=sources, coverage=result)


if __name__ == "__main__":
    print(json.dumps(forecast_audit([Path(arg) for arg in sys.argv[1:]]), indent=2))
