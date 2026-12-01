"""Check the committed result table against newly generated replay JSON."""
import argparse
import csv
import json
import math
from pathlib import Path


def comparison_rows(baseline, sensitivity, public):
    replay_sets = [
        ("technical_baseline", baseline),
        ("public_reference_through_2024_04_05", public["replay"]),
        *((f"archive_expiry_buffer_{run['sensitivity']['calendarDays']}d", run)
          for run in sensitivity["scenarios"]),
    ]
    expected = {}
    for scenario, run in replay_sets:
        for row in run["executionComparison"]:
            key = (scenario, *row["group"].split("|"))
            if key in expected:
                raise ValueError(f"Duplicate replay key {key}")
            expected[key] = row
    return expected


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    for argument in ("committed", "baseline", "sensitivity", "public"):
        parser.add_argument(argument, type=Path)
    args = parser.parse_args()
    expected = comparison_rows(*(json.loads(getattr(args, name).read_text())
                                 for name in ("baseline", "sensitivity", "public")))
    observed = set()
    with args.committed.open() as stream:
        for row in csv.DictReader(stream):
            key = tuple(row.pop(name) for name in ("scenario", "strategy", "horizon", "period"))
            if key in observed or key not in expected:
                raise SystemExit(f"Unexpected key {key}")
            observed.add(key)
            for field, committed in row.items():
                actual = expected[key][field]
                valid = committed == "" if actual is None else (
                    committed != "" and math.isclose(float(committed), float(actual),
                        rel_tol=0, abs_tol=0.0000005001)
                )
                if not valid:
                    raise SystemExit(f"Mismatch {key} {field}: {committed!r} vs {actual!r}")
    if observed != expected.keys():
        raise SystemExit(f"Missing rows: {expected.keys() - observed}")
    print(f"Verified {len(observed)} rows, including all numeric fields at CSV precision.")
