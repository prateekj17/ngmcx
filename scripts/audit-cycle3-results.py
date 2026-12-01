"""Independently compare both committed Cycle 3 CSVs with regenerated JSON."""
import argparse
import csv
import json
import math
from pathlib import Path


def verify(path, dimensions, actual):
    with path.open() as stream:
        table = csv.DictReader(stream)
        count = 0
        for row in table:
            key = tuple(row.pop(field) for field in dimensions)
            values = actual.pop(key)
            for field, committed in row.items():
                value = values[field]
                ok = committed == "" if value is None else (
                    committed != "" and math.isclose(float(committed), value,
                                                     rel_tol=0, abs_tol=0.0000005001)
                )
                if not ok:
                    raise ValueError(f"Mismatch {key} {field}: {committed!r} vs {value!r}")
            count += 1
    if actual:
        raise ValueError(f"Missing committed rows: {actual.keys()}")
    print(f"{path}: matched {count} rows at published precision")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for field in ("baseline", "sensitivity", "hypotheses"):
        parser.add_argument(field,type=Path)
    args = parser.parse_args()
    baseline = json.loads(args.baseline.read_text())
    sensitivity = json.loads(args.sensitivity.read_text())
    scenarios = [("technical_legacy_reconciled", baseline)]
    scenarios.extend((f"buffer_{row['sensitivity']['calendarDays']}d", row)
                     for row in sensitivity["scenarios"])
    verified = {}
    for scenario, values in scenarios:
        for row in values["executionComparison"]:
            key = (scenario, *row["group"].split("|"))
            if key in verified:
                raise ValueError(f"Duplicate replay row {key}")
            verified[key] = row
    verify(Path("docs/CYCLE3_RECONCILED_REPLAY.csv"),
           ("scenario","strategy","horizon","period"),verified)
    hypotheses = json.loads(args.hypotheses.read_text())["replay"]["executionComparison"]
    keyed = {tuple(row["group"].split("|")):row for row in hypotheses}
    if len(keyed) != len(hypotheses):
        raise ValueError("Duplicate hypothesis keys")
    verify(Path("docs/CYCLE3_HYPOTHESES_RESULTS.csv"),
           ("strategy","horizon","period","regime"),keyed)
