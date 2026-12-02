"""SYNTHETIC, official binary Protobuf → collector → on-disk DB → read model."""
import json
import sqlite3
import tempfile
from decimal import Decimal
from pathlib import Path
from unittest.mock import patch

from MarketDataFeedV3_pb2 import FeedResponse
from adapter import Store, Upstox, collect, contract_id, discover
from test_adapter import END, START, FixtureFeed, fixture_master

items = discover(fixture_master(), START)
key = items[0]["instrument_key"]
clock = FixtureFeed()
provider = Upstox("unused", END + 30, now=clock.now)
provider._data = lambda _: {"authorized_redirect_uri": "wss://fixture.upstox.com/feed"}
provider.candles = clock.candles


class FixtureSocket:
    def send_binary(self, data):
        assert json.loads(data)["data"]["mode"] == "full"

    def recv(self):
        clock.clock += 1
        if clock.connections == 1 and clock.clock > START + 121:
            return b""
        feed = FeedResponse(currentTs=(START+121)*1000)
        for item in items:
            market = feed.feeds[item["instrument_key"]].fullFeed.marketFF
            market.ltpc.ltp, market.ltpc.ltt = 301.2, (START+120)*1000
            market.vtt, market.oi = 800, 250
            market.marketLevel.bidAskQuote.add(bidP=301.1, bidQ=2, askP=301.3, askQ=4)
        if clock.connections > 1 and clock.clock > START+130:
            clock.clock = END
        return feed.SerializeToString()

    def close(self):
        pass


def connect(*args, **kwargs):
    clock.connections += 1
    return FixtureSocket()


with tempfile.TemporaryDirectory() as directory:
    path = Path(directory)/"synthetic.sqlite3"
    store = Store(sqlite3.connect(path))
    store.initialize()
    with patch("websocket.create_connection", side_effect=connect):
        assert set(collect(provider, store, items, START, END, clock.now, clock.sleep).values()) == {0}
    store.conn.close()
    store = Store(sqlite3.connect(path))
    contract = contract_id(items[0])
    payload = store.snapshot(contract, START+126, 30, "SYNTHETIC")
    assert payload["state"] == "OBSERVED"
    assert payload["observation"]["cumulativeVolume"] == 800
    assert Decimal(payload["observation"]["oi"]) == 250
    assert payload["observation"]["depth"][0]["askSize"] == 4
    assert store.snapshot(contract, START, 30, "SYNTHETIC")["state"] == "MISSING"
    assert store.snapshot(contract, END, 30, "SYNTHETIC")["state"] == "STALE"
    assert store.snapshot(contract, END, 30, "SYNTHETIC", False)["state"] == "UNAVAILABLE"
    assert store.rollup(contract, START, END)[-1] == 25
    assert store.query("SELECT COUNT(*) FROM falcon_frr_snapshot").fetchone() == (4,)
    bars = [tuple(row) for row in store.query(
        "SELECT start_utc,o,h,l,c,volume,observed FROM falcon_stage_candle WHERE contract=? ORDER BY start_utc",
        (contract,))]
    print(json.dumps({"fixture": "SYNTHETIC", "snapshot": payload, "bars1m": bars,
                      "derivedBar5m": [str(v) for v in store.rollup(contract, START, END)]},
                     indent=2))
    try:
        store.prune_snapshots(END)
        raise AssertionError("Retention was not gated")
    except ValueError:
        pass
    assert store.prune_snapshots(END, approved=True) == 4
    assert store.rollup(contract, START, END)[-1] == 25
    store.conn.close()
print("PASS: binary → decode → reconnect/REST → disk → reopen → read model → retention")
