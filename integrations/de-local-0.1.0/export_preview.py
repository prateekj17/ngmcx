"""Record bounded responses from the verified DE adapter for the hosted synthetic replay."""
import base64
import gzip
import json
from pathlib import Path
from adapter import Adapter

ROOT = Path(__file__).resolve().parent
START = 1796364000000
END = START + 300 * 60_000
CUTOFFS = [START + minute * 60_000 + 20 for minute in (6, 70, 170)] + [END + 120_000]
LIMIT = 48
STALE = 60_000


def record(adapter):
    pages = {}
    for contract in adapter.contracts:
        exact = contract["id"]
        cursor = None
        pages[exact] = []
        for cutoff in CUTOFFS:
            stage = []
            while True:
                page = adapter.read(exact, cutoff_ms=cutoff, stale_after_ms=STALE,
                                    start_ms=START, end_ms=END, cursor=cursor, limit=LIMIT)
                stage.append({"input": cursor, "result": page})
                cursor = page["cursor"]
                if not page["has_more"]:
                    break
            pages[exact].append(stage)
    return {"mode": "SYNTHETIC", "schema_version": "0.1.0", "digest": adapter.digest,
            "contracts": adapter.contracts, "cutoffs": CUTOFFS, "pages": pages}


if __name__ == "__main__":
    digest = (ROOT / "FIXTURE_SHA256SUMS.txt").read_text().split()[0]
    payload = record(Adapter(ROOT / "weekend.sqlite", digest))
    encoded = base64.b64encode(gzip.compress(json.dumps(payload, separators=(",", ":")).encode(), mtime=0)).decode()
    (ROOT / "preview-recording.json").write_text(json.dumps({"gzipBase64": encoded}) + "\n")
