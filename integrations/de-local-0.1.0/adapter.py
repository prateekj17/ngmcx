"""FALCON NG synthetic SQLite adapter v0.1.0. Python 3.11+."""
import hashlib
import json
import sqlite3
from contextlib import closing
from pathlib import Path

VERSION = "0.1.0"
APPLICATION_ID = 0x46414C43
STATES = {"AVAILABLE", "UNAVAILABLE", "INVALID", "UNRESOLVED"}
FIELDS = ("price", "volume", "oi", "depth")
MAX_MS = 2**53 - 1
MAX_FIXTURE_BYTES = 32 * 1024 * 1024


class Adapter:
    def __init__(self, path, trusted_sha256):
        # Read the sealed fixture once. SQLite deserializes these exact verified bytes.
        with Path(path).open("rb") as source:
            self.image = source.read(MAX_FIXTURE_BYTES + 1)
        self.digest = hashlib.sha256(self.image).hexdigest()
        if len(self.image) > MAX_FIXTURE_BYTES or self.digest != trusted_sha256:
            raise ValueError("FIXTURE_INTEGRITY_FAILED")
        with closing(self._connect()) as db:
            self.store_epoch = db.execute("SELECT epoch FROM fixture").fetchone()[0]
            self.contracts = tuple(dict(row) for row in db.execute(
                "SELECT * FROM contracts ORDER BY id"
            ))

    def _connect(self):
        db = sqlite3.connect(":memory:")
        try:
            db.deserialize(self.image)
            db.row_factory = sqlite3.Row
            db.execute("PRAGMA trusted_schema=OFF")
            db.execute("PRAGMA query_only=ON")
            if db.execute("PRAGMA application_id").fetchone()[0] != APPLICATION_ID:
                raise ValueError("SYNTHETIC_FIXTURE_REQUIRED")
            return db
        except BaseException:
            db.close()
            raise

    def read(self, contract, *, cutoff_ms, stale_after_ms, start_ms,
             end_ms, cursor=None, limit=100):
        """Latest snapshot plus a bounded change page as of the requested cutoff."""
        numbers = (cutoff_ms, stale_after_ms, start_ms, end_ms)
        if any(type(value) is not int or not 0 <= value <= MAX_MS for value in numbers):
            raise ValueError("INVALID_CLOCK")
        if not start_ms < end_ms or type(limit) is not int or not 1 <= limit <= 500:
            raise ValueError("INVALID_QUERY_BOUNDS")
        if contract not in {row["id"] for row in self.contracts}:
            raise ValueError("UNKNOWN_EXACT_CONTRACT")
        scope = [self.digest, contract, start_ms, end_ms]
        after = 0
        if cursor is not None:
            if (not isinstance(cursor, dict) or cursor.get("scope") != scope
                    or type(cursor.get("batch")) is not int or cursor["batch"] < 0
                    or type(cursor.get("cutoff_ms")) is not int
                    or not 0 <= cursor["cutoff_ms"] <= cutoff_ms):
                raise ValueError("INVALID_CURSOR")
            after = cursor["batch"]

        with closing(self._connect()) as db:
            # Fixture batches have a monotonic trusted receipt/commit visibility clock.
            watermark = db.execute(
                "SELECT COALESCE(MAX(batch), 0) FROM events WHERE visible_ms <= ?",
                (cutoff_ms,),
            ).fetchone()[0]
            if after > watermark:
                raise ValueError("CURSOR_AHEAD_OF_WATERMARK")
            snapshot = db.execute(
                """SELECT * FROM events WHERE contract=? AND kind='SNAPSHOT'
                   AND batch<=? ORDER BY batch DESC LIMIT 1""",
                (contract, watermark),
            ).fetchone()
            rows = db.execute(
                """SELECT * FROM events WHERE contract=? AND batch>? AND batch<=?
                   AND event_ms>=? AND event_ms<? ORDER BY batch LIMIT ?""",
                (contract, after, watermark, start_ms, end_ms, limit + 1),
            ).fetchall()

        more = len(rows) > limit
        page = rows[:limit]
        return {
            "schema_version": VERSION,
            "mode": "SYNTHETIC",
            "contract_id": contract,
            "cutoff_ms": cutoff_ms,
            "watermark": {"epoch": self.store_epoch, "batch": watermark},
            "snapshot": self._event(snapshot, cutoff_ms, stale_after_ms) if snapshot else {
                "state": "UNAVAILABLE",
                "fields": {name: {"state": "UNAVAILABLE", "value": None,
                                  "source_ms": None} for name in FIELDS},
            },
            "changes": [self._event(row, cutoff_ms, stale_after_ms) for row in page],
            "has_more": more,
            "cursor": {"scope": scope, "cutoff_ms": cutoff_ms,
                       "batch": page[-1]["batch"] if more else watermark},
            "action": None,
        }

    def _event(self, row, cutoff, stale_after):
        record = dict(row)
        fields = json.loads(record.pop("payload"))
        for field in fields.values():
            if field["state"] not in STATES:
                raise ValueError("INVALID_FIXTURE_FIELD_STATE")
            if field["state"] == "AVAILABLE" and cutoff - field["source_ms"] > stale_after:
                field["state"] = "STALE"
        record["fields"] = fields
        record["store_epoch"] = self.store_epoch
        return record
