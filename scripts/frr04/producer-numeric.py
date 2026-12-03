"""Export actual frr02.1 writer output from disposable SQLite for the numeric test."""
import json
import sqlite3
import sys
from pathlib import Path

supplier = Path(sys.argv[1]).resolve()
sys.path.insert(0, str(supplier))
from ledger import Journal, Session

db = sqlite3.connect(":memory:")
db.executescript((supplier / "schema.sql").read_text())
class Store:
    query = staticmethod(db.execute)

start = 1796182200000
key = "UPSTOX:NATURALGAS:1796192200000:MCX_FO|1"
producer = Journal(Store(), Session("2026-12-02", start, start + 300000), "SYNTHETIC")
price = "300.000000000000000001"
for index in range(5):
    event = start + 60000 * index
    producer.append(key, event, event + 60000, event + 60000,
                    [price, "301", "299", price, 9223372036854775807],
                    order=1, capture=f"minute-{index}")
print(json.dumps(list(db.execute("SELECT * FROM falcon_frr02_minute ORDER BY event_ms"))))
