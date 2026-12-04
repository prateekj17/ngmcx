import sqlite3
import unittest

from adapter import Adapter

BASE = 1796364000000
DEC = "SYNTH:MCX:NATURALGAS:2026-12"


class IntegrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with open("FIXTURE_SHA256SUMS.txt") as sidecar:
            cls.digest = sidecar.read().split()[0]
        cls.adapter = Adapter("weekend.sqlite", cls.digest)

    def read(self, contract=DEC, cutoff=BASE + 20, **kwargs):
        return self.adapter.read(contract, cutoff_ms=cutoff, stale_after_ms=1000,
                                 start_ms=BASE, end_ms=BASE + 20_000_000, **kwargs)

    def test_identity(self):
        self.assertEqual(len(self.adapter.contracts), 4)
        with self.assertRaisesRegex(ValueError, "UNKNOWN_EXACT_CONTRACT"):
            self.read("NATURALGAS")
        for row in self.adapter.contracts:
            snapshot = self.read(row["id"])["snapshot"]
            self.assertEqual(snapshot["contract"], row["id"])

    def test_cutoff_and_provenance(self):
        self.assertEqual(self.read(cutoff=BASE + 19)["snapshot"]["state"], "UNAVAILABLE")
        row = self.read()["snapshot"]
        self.assertEqual((row["source"], row["receipt_ms"], row["committed_ms"]),
                         ("SYNTH_FIXTURE", BASE + 10, BASE + 20))
        self.assertEqual(len(row["raw_sha256"]), 64)

    def test_freshness_and_independent_fields(self):
        actual = [self.read(row["id"], cutoff=BASE + 1001)["snapshot"]["fields"]
                  for row in self.adapter.contracts]
        self.assertEqual({fields["oi"]["state"] for fields in actual},
                         {"STALE", "INVALID", "UNRESOLVED", "UNAVAILABLE"})
        for fields in actual:
            self.assertEqual(fields["price"]["state"], "STALE")
            self.assertEqual(fields["depth"]["state"], "UNAVAILABLE")
            self.assertEqual(fields["volume"]["value"], "0")

    def test_paging_and_refresh(self):
        first = self.read(cutoff=BASE + 120020, limit=1)
        second = self.read(cutoff=BASE + 120020, limit=2, cursor=first["cursor"])
        later = self.read(cutoff=BASE + 180020, cursor=second["cursor"])
        self.assertTrue(first["has_more"])
        self.assertFalse(second["has_more"])
        self.assertEqual([r["kind"] for r in second["changes"]], ["CANDLE_1M", "SNAPSHOT"])
        self.assertEqual(len(later["changes"]), 1)
        self.assertIsNone(later["action"])
        with self.assertRaisesRegex(ValueError, "INVALID_CURSOR"):
            self.read("SYNTH:MCX:NATGASMINI:2026-12", cursor=first["cursor"])

    def test_integrity_and_query_read_only(self):
        with self.assertRaisesRegex(ValueError, "FIXTURE_INTEGRITY_FAILED"):
            Adapter("weekend.sqlite", "0" * 64)
        with self.adapter._connect() as db:
            with self.assertRaisesRegex(sqlite3.OperationalError, "readonly"):
                db.execute("DELETE FROM events")

    def test_half_open_range_and_bounds(self):
        result = self.adapter.read(DEC, cutoff_ms=BASE + 60020, stale_after_ms=1000,
                                   start_ms=BASE, end_ms=BASE + 60000)
        self.assertEqual(len(result["changes"]), 1)
        with self.assertRaisesRegex(ValueError, "INVALID_QUERY_BOUNDS"):
            self.read(limit=501)


if __name__ == "__main__":
    unittest.main()
