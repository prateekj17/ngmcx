"""Build attribution and research prediction rows from entitled point-in-time snapshots."""
import argparse
import json
import math
import re
from datetime import datetime,timedelta
from decimal import Decimal
from pathlib import Path

from benchmark import InstrumentMap, Observation, reference

MAP_TIMES = ("effective_at","end_at","published_at")
OBS_TIMES = ("event","available","received")


def parse(data, fields):
    return {k:datetime.fromisoformat(v) if k in fields else v for k,v in data.items()}


def run(data):
    mode = data["mode"]
    if mode not in ("SYNTHETIC","AUTHORIZED_RESEARCH"):
        raise ValueError("UNKNOWN_MODE")
    if mode=="AUTHORIZED_RESEARCH" and not all(data.get(k) for k in (
            "entitlement_id","source_manifest_id","calendar_version","review_id")):
        raise ValueError("UNREVIEWED_DATASET")
    policy = data["policy"]
    age,skew = (timedelta(seconds=policy[k]) for k in ("max_age_seconds","max_skew_seconds"))
    if not policy.get("version") or not data["snapshots"] or policy["bar_seconds"] <= 0:
        raise ValueError("MISSING_POLICY_OR_ROWS")
    measure, previous = [],{}
    seen = set()
    for row in sorted(data["snapshots"],key=lambda x:datetime.fromisoformat(x["cutoff"])):
        cutoff=datetime.fromisoformat(row["cutoff"])
        mapping=InstrumentMap(**parse(row["mapping"],MAP_TIMES))
        if not re.fullmatch(r"[0-9]{4}-(0[1-9]|1[0-2])",mapping.delivery):
            raise ValueError("INVALID_DELIVERY")
        key=(row["session"],mapping.mcx_id,mapping.ny_id,mapping.source_version,cutoff.isoformat())
        if key in seen:
            raise ValueError("DUPLICATE_SNAPSHOT")
        seen.add(key)
        rows = [Observation(**parse({**v,"price":Decimal(v["price"])},OBS_TIMES))
                for v in row["observations"]]
        lane=(row["session"],mapping.mcx_id,mapping.ny_id,mapping.source_version)
        record={"key":key,"product":row["product"],"status":"VALID"}
        if row["product"] not in ("STANDARD","MINI"):
            raise ValueError("UNKNOWN_PRODUCT")
        try:
            value=reference(mapping,rows,cutoff,age,skew)
        except ValueError as exc:
            record.update(status="BENCHMARK_UNAVAILABLE",reason=str(exc))
            previous.pop(lane,None)
            measure.append(record)
            continue
        refs={r.source_id:r for r in rows}
        if len(refs)!=len(rows):
            raise ValueError("DUPLICATE_SOURCE_ROW_ID")
        prices=[float(refs[key].price) for key in value["input_sources"]]
        if not all(math.isfinite(x) and x>0 for x in prices):
            raise ValueError("INVALID_NUMERIC_PRICE")
        record.update(reference_inr_mmbtu=str(value["reference_inr_mmbtu"]),
                      basis_inr_mmbtu=str(value["basis_inr_mmbtu"]),source_ids=value["input_sources"],
                      log_basis=math.log(prices[2])-math.log(prices[0])-math.log(prices[1]))
        if lane in previous:
            prev_cut,prev_prices,prev_record=previous[lane]
            delta=cutoff-prev_cut
            if delta==timedelta(seconds=policy["bar_seconds"]):
                change=[math.log(a/b) for a,b in zip(prices,prev_prices)]
                record["attribution"]={"hh":change[0],"fx":change[1],"mcx":change[2],"from":prev_cut.isoformat()}
                prev_record["prediction_target"]={"next_mcx_log_return":change[2],"label_end":cutoff.isoformat()}
        previous[lane]=(cutoff,prices,record)
        measure.append(record)
    return {"mode":mode,"policy_version":policy["version"],"snapshots":measure}


def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("input",type=Path)
    ap.add_argument("output",type=Path)
    a=ap.parse_args()
    a.output.write_text(json.dumps(run(json.loads(a.input.read_text())),indent=2,allow_nan=False)+"\n")


if __name__=="__main__":
    main()
