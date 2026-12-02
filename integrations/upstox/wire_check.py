"""SYNTHETIC Protobuf smoke test with the official compiled wire schema."""
from unittest.mock import patch

from MarketDataFeedV3_pb2 import FeedResponse
from adapter import Upstox


class FixtureSocket:
    def send_binary(self, data):
        assert b'"instrumentKeys": ["MCX_FO|999"]' in data

    def recv(self):
        feed = FeedResponse()
        feed.feeds["MCX_FO|999"].fullFeed.marketFF.oi = 250
        return feed.SerializeToString()

    def close(self):
        pass


provider = Upstox("unused", 2, now=lambda: 1)
provider._data = lambda _: {"authorized_redirect_uri": "wss://fixture.upstox.com/feed"}
with patch("websocket.create_connection", return_value=FixtureSocket()):
    stream = provider.stream(["MCX_FO|999"])
    assert next(stream) == (1, {"MCX_FO|999": "250.0"})
    stream.close()
print("PASS: serialized synthetic packet using the official Protobuf schema")
