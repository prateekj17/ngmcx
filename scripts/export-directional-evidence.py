"""Export reconciled directional research metrics without changing the replay inputs."""
import argparse
import csv
import json
from pathlib import Path

KEYS = ("sample", "product", "portfolio", "strategy", "horizon", "period")
FIELDS = ("trades", "winRate", "expectancyInr", "profitFactor", "netInr", "drawdownInr")


def export(data, path, dimensions):
    with path.open("w", newline="") as output:
        writer = csv.writer(output, lineterminator="\n")
        writer.writerow([*dimensions, *(f"{scenario}.{field}"
                                        for scenario in ("base", "stressed") for field in FIELDS)])
        for row in data:
            values = (row[scenario][field] for scenario in ("base", "stressed") for field in FIELDS)
            writer.writerow([*(row[d] for d in dimensions),
                             *(round(v, 6) if isinstance(v, float) else v for v in values)])


def check_combined(summary):
    lookup = {tuple(row[k] for k in (*KEYS, "slice")): row for row in summary}
    if len(lookup) != len(summary):
        raise ValueError("Duplicate result key")
    count = 0
    for key, row in lookup.items():
        if row["portfolio"] != "COMBINED" or row["slice"] != "PORTFOLIO" or row["strategy"] == "cash":
            continue
        left, right = lookup[(*key[:-1], "LONG")], lookup[(*key[:-1], "SHORT")]
        for scenario in ("base", "stressed"):
            for field in ("trades", "netInr"):
                if abs(row[scenario][field] - left[scenario][field] - right[scenario][field]) > 0.000001:
                    raise ValueError(f"Combined side slices do not reconcile: {key} {scenario} {field}")
        count += 1
    return count


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = json.loads(args.input.read_text())
    reconciled = check_combined(data["summary"])
    export(data["summary"], args.output / "BIDIRECTIONAL_SUMMARY.csv", (*KEYS, "slice"))
    export(data["regimes"], args.output / "BIDIRECTIONAL_REGIMES.csv", (*KEYS, "dimension", "label"))
    evidence = {k: v for k, v in data.items() if k not in ("summary", "regimes")}
    evidence.update(combinedDecompositionsVerified=reconciled,
                    summaryRows=len(data["summary"]), regimeRows=len(data["regimes"]))
    (args.output / "BIDIRECTIONAL_SOURCE_AUDIT.json").write_text(json.dumps(evidence, indent=2) + "\n")
    print(f"{reconciled} combined counts and P&L pairs reconcile; "
          f"{evidence['summaryRows']} summary and {evidence['regimeRows']} regime rows exported.")
