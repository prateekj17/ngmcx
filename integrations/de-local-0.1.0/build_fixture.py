"""Generate entirely fabricated, deterministic SQLite data for weekend UAT."""
import hashlib
import json
import sqlite3
from pathlib import Path

from adapter import APPLICATION_ID


def generate(path, count=1200):
    with sqlite3.connect(path) as db:
        db.executescript(f"""
            PRAGMA application_id={APPLICATION_ID};
            CREATE TABLE fixture(epoch TEXT NOT NULL);
            INSERT INTO fixture VALUES ('synthetic-weekend-v1');
            CREATE TABLE contracts(id TEXT PRIMARY KEY, venue TEXT, product TEXT,
                                   maturity TEXT, size_class TEXT);
            CREATE TABLE events(batch INTEGER PRIMARY KEY, contract TEXT, kind TEXT,
                event_ms INTEGER, availability_ms INTEGER, receipt_ms INTEGER,
                committed_ms INTEGER, visible_ms INTEGER, source TEXT,
                capture_id TEXT, raw_sha256 TEXT, state TEXT, payload TEXT);
            CREATE INDEX by_visibility ON events(visible_ms, batch);
            CREATE INDEX by_contract_batch ON events(contract, batch);
            CREATE INDEX by_snapshot ON events(contract, kind, batch);
        """)
        contracts = [
            (f"SYNTH:MCX:{product}:{month}", "MCX", product, month, size_class)
            for month in ("2026-12", "2027-01")
            for product, size_class in (("NATURALGAS", "STANDARD"), ("NATGASMINI", "MINI"))
        ]
        db.executemany("INSERT INTO contracts VALUES (?,?,?,?,?)", contracts)
        for i in range(count):
            contract = contracts[i % 4][0]
            kind = "SNAPSHOT" if i % 8 < 4 else "CANDLE_1M"
            t = (i // 4) * 60000 + 1796364000000

            def field(value, state="AVAILABLE"):
                return {"state": state, "value": value if state == "AVAILABLE" else None,
                        "source_ms": t if state == "AVAILABLE" else None}

            state = {1: "UNAVAILABLE", 2: "INVALID", 3: "UNRESOLVED"}.get(i % 8, "AVAILABLE")
            fields = (
                {"price": field("300.1"), "volume": field("0"),
                 "oi": field("123", state), "depth": field(None, "UNAVAILABLE")}
                if kind == "SNAPSHOT" else
                {"open": field("300"), "high": field("302"), "low": field("299"),
                 "close": field("301"), "volume": field("0")}
            )
            payload = json.dumps(fields, sort_keys=True, separators=(",", ":"))
            capture = f"synthetic:{i + 1}"
            raw = json.dumps([contract, kind, t, capture, fields],
                             sort_keys=True, separators=(",", ":"))
            db.execute("INSERT INTO events VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)",
                       (i + 1, contract, kind, t, t + 5, t + 10, t + 20, t + 20,
                        "SYNTH_FIXTURE", capture, hashlib.sha256(raw.encode()).hexdigest(),
                        "AVAILABLE", payload))


if __name__ == "__main__":
    path = Path("weekend.sqlite")
    generate(path)
    print(hashlib.sha256(path.read_bytes()).hexdigest(), path.name)
