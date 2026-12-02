"""SYNTHETIC fixtures. No network, brokerage account or production database."""
import io
import json
import sqlite3
import tempfile
import unittest
from types import SimpleNamespace
from unittest.mock import patch
from decimal import Decimal
from datetime import datetime, timezone
from pathlib import Path
from urllib.error import HTTPError

from adapter import (CredentialsUnavailable, RequestFailed, Store, Upstox, collect,
                     contract_id, discover, repair, unix)

START = unix("2026-12-02T09:00:00+05:30")
END = START + 300


def fixture_master():
    return [{"asset_symbol": p, "name": "NATURALGAS", "exchange": "MCX",
             "segment": "MCX_FO", "instrument_type": "FUT", "expiry": ts*1000,
             "last_trading_date": ts*1000, "instrument_key": f"MCX_FO|{i*10+j}"}
            for i,p in enumerate(("NATURALGAS", "NATGASMINI"))
            for j,ts in enumerate((START-10, START+10000, START+20000))]


class FixtureFeed:
    def __init__(self):
        self.clock = START+120
        self.connections = 0
        self.reads = 0

    def now(self):
        return self.clock

    def sleep(self, seconds):
        self.clock += seconds

    def candles(self, key, day):
        self.reads += 1
        result = []
        for minute in range(5):
            if self.connections < 2 and minute == 1:
                continue
            stamp = datetime.fromtimestamp(START + minute*60, timezone.utc).isoformat()
            result.append([stamp, 300, 302, 299, 301, 5, 999])
        return result[::-1]

    def stream(self, keys):
        self.connections += 1
        yield self.clock, dict.fromkeys(keys, "100")
        self.clock += 1
        yield self.clock, dict.fromkeys(keys, "100")
        if self.connections == 1:
            raise RequestFailed("synthetic disconnect")
        self.clock = END
        yield self.clock, dict.fromkeys(keys, "200")


class Tests(unittest.TestCase):
    def setUp(self):
        self.store = Store(sqlite3.connect(":memory:"))
        self.store.initialize()
        self.items = discover(fixture_master(), START)

    def test_pipeline_disconnect_restart_and_cutoff(self):
        self.assertEqual([i["asset_symbol"] for i in self.items],
                         ["NATURALGAS"]*2+["NATGASMINI"]*2)
        feed = FixtureFeed()
        self.assertEqual(set(collect(feed, self.store, self.items, START, END,
                                     feed.now, feed.sleep).values()), {0})
        self.assertEqual(feed.connections, 2)
        key = contract_id(self.items[0])
        self.assertIsNone(self.store.rollup(key, START, END-1))
        self.assertEqual(self.store.rollup(key, START, END)[-1], 25)
        self.assertEqual(self.store.last_oi(key), "100")
        list(repair(feed, self.store, self.items, START, END, feed.now))
        self.assertEqual(self.store.query("SELECT COUNT(*) FROM falcon_stage_candle").fetchone(), (20,))
        with self.store.conn:
            self.store.insert_bar(key, START, END+20, ["300", "302", "299", "301", 7])
        self.assertEqual(self.store.rollup(key, START, END)[-1], 25)
        self.assertEqual(self.store.rollup(key, START, END+20)[-1], 27)

    def test_gap_and_invalid_bar(self):
        feed = FixtureFeed()
        self.assertEqual(set(dict(repair(feed, self.store, self.items, START, END,
                                         feed.now)).values()), {1})
        self.assertIsNone(self.store.rollup(contract_id(self.items[0]), START, END))
        rows = feed.candles("", None)
        rows[-1][2] = 100
        feed.candles = lambda *_: rows
        with self.assertRaises(ValueError):
            list(repair(feed, self.store, self.items, START, END, feed.now))

    def test_stream_subscription_and_decoded_oi(self):
        provider = Upstox("unused", END, now=lambda: START)
        provider._data = lambda path: {"authorized_redirect_uri": "wss://feed.upstox.com/path"}
        class Socket:
            def send_binary(self, data):
                self.subscription = json.loads(data)
            def recv(self):
                return b"synthetic-proto"
            def close(self):
                self.closed = True
        socket = Socket()
        market = SimpleNamespace(oi=250, vtt=44, ltpc=SimpleNamespace(ltt=START*1000, ltp=300),
                                 marketLevel=SimpleNamespace(bidAskQuote=[]))
        feed = SimpleNamespace(HasField=lambda _: True, fullFeed=SimpleNamespace(
            HasField=lambda _: True, marketFF=market))
        decoder = SimpleNamespace(FromString=lambda packet: SimpleNamespace(
            feeds={"MCX_FO|123": feed}, currentTs=START*1000))
        with patch.dict("sys.modules", {
            "websocket": SimpleNamespace(create_connection=lambda *a, **k: socket),
            "MarketDataFeedV3_pb2": SimpleNamespace(FeedResponse=decoder),
        }):
            stream = provider.stream(["MCX_FO|123"])
            observed, packets = next(stream)
            self.assertEqual(observed, START)
            self.assertEqual(Decimal(packets["MCX_FO|123"]["oi"]), 250)
            self.assertEqual(socket.subscription["data"],
                             {"mode": "full", "instrumentKeys": ["MCX_FO|123"]})
            stream.close()
            self.assertTrue(socket.closed)

    def test_rest_auth_path_and_fail_closed(self):
        with tempfile.TemporaryDirectory() as work:
            token = Path(work)/"token"
            token.write_text("SYNTHETIC")
            token.chmod(0o600)
            provider = Upstox(token, START+1, now=lambda: START, sleep=lambda _: None)
            class FakeHTTP:
                def open(self, request, timeout):
                    assert request.full_url.endswith("MCX_FO%7C123/minutes/1")
                    assert request.get_header("Authorization") == "Bearer SYNTHETIC"
                    return io.BytesIO(json.dumps({"status":"success","data":{"candles":[]}}).encode())
            provider.opener = FakeHTTP()
            self.assertEqual(provider.candles("MCX_FO|123"), [])
            class ExpiredHTTP:
                def open(self, request, timeout):
                    raise HTTPError(request.full_url, 401, "", None, None)
            provider.opener = ExpiredHTTP()
            with self.assertRaises(CredentialsUnavailable):
                provider.candles("MCX_FO|123")
            provider.expires_at = START
            with self.assertRaises(CredentialsUnavailable):
                provider.candles("MCX_FO|123")


if __name__ == "__main__":
    unittest.main(verbosity=2)
