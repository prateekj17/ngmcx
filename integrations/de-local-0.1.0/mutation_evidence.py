"""Test-only alteration of a copied synthetic store. The handoff SQLite is never modified."""
import hashlib
import json
import shutil
import sqlite3
import tempfile
from pathlib import Path

from adapter import Adapter
from export_preview import CUTOFFS, ROOT, START, record


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


with tempfile.TemporaryDirectory() as directory:
    path = Path(directory) / "mutated.sqlite"
    shutil.copyfile(ROOT / "weekend.sqlite", path)
    with sqlite3.connect(path) as db:
        exact = "SYNTH:MCX:NATURALGAS:2026-12"
        for kind, minute, replacements in [
            ("SNAPSHOT", 70, {"price": "322.4", "volume": "7", "depth": "321.9 bid / 322.6 ask"}),
            ("CANDLE_1M", 69, {"close": "315", "high": "316", "volume": "9"}),
        ]:
            batch, receipt, payload, capture = db.execute(
                "SELECT batch,event_ms,payload,capture_id FROM events WHERE contract=? AND kind=? AND event_ms=?",
                (exact, kind, START + minute * 60_000),
            ).fetchone()
            fields = json.loads(payload)
            for field, value in replacements.items():
                fields[field] = {"value": value, "state": "AVAILABLE", "source_ms": receipt}
            digest = hashlib.sha256(json.dumps([exact, kind, receipt, capture, fields],sort_keys=True).encode()).hexdigest()
            db.execute("UPDATE events SET payload=?,raw_sha256=? WHERE batch=?", (json.dumps(fields), digest, batch))
    result = record(Adapter(path, sha(path)))
    page = result["pages"][exact][1][-1]["result"]
    assert page["cutoff_ms"] == CUTOFFS[1] and page["snapshot"]["fields"]["price"]["value"] == "322.4"
    print(json.dumps(result))
