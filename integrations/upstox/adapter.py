"""Read-only Upstox staging adapter. Run test_adapter.py for offline validation."""
import gzip
import hashlib
import json
import os
import re
import ssl
import time
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import quote, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

UTC = timezone.utc
PRODUCTS = ("NATURALGAS", "NATGASMINI")
MASTER = "https://assets.upstox.com/market-quote/instruments/exchange/MCX.json.gz"
API = "https://api.upstox.com"


class CredentialsUnavailable(RuntimeError):
    pass


class RequestFailed(RuntimeError):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def unix(iso):
    value = datetime.fromisoformat(iso)
    if value.utcoffset() is None:
        raise ValueError("Expected an explicit UTC offset")
    return int(value.timestamp())


def discover(items, now):
    groups = {product: [] for product in PRODUCTS}
    for item in items:
        product = item.get("asset_symbol")
        if (product in groups and item.get("segment") == "MCX_FO"
                and item.get("exchange") == "MCX" and item.get("instrument_type") == "FUT"
                and int(item["last_trading_date"]) > now * 1000):
            if not re.fullmatch(r"MCX_FO\|[0-9]+", item["instrument_key"]):
                raise ValueError("Unexpected provider key")
            groups[product].append(item)
    selected = [item for product in PRODUCTS for item in
                sorted(groups[product], key=lambda row: int(row["expiry"]))[:2]]
    if (len(selected) != 4 or len({i["instrument_key"] for i in selected}) != 4
            or any(len({i["expiry"] for i in groups[p]}) < 2 for p in PRODUCTS)):
        raise ValueError("Expected two distinct active expiries per product")
    return selected


class Upstox:
    def __init__(self, token_file, expires_at, now=time.time, sleep=time.sleep):
        self.token_file = Path(token_file)
        self.expires_at = expires_at
        self.now, self.sleep = now, sleep
        self.last_request = float("-inf")
        self.opener = build_opener(NoRedirect)

    def _get(self, path, authenticated=True):
        headers = {"Accept": "application/json"}
        url = API + path if authenticated else MASTER
        if authenticated:
            if self.now() >= self.expires_at:
                raise CredentialsUnavailable("Analytics Token expired")
            try:
                if self.token_file.stat().st_mode & 0o077:
                    raise CredentialsUnavailable("Protect token file with mode 0600")
                token = self.token_file.read_text().strip()
            except OSError:
                raise CredentialsUnavailable("Analytics Token unavailable") from None
            if not token or any(c.isspace() for c in token):
                raise CredentialsUnavailable("Invalid Analytics Token format")
            self.sleep(max(0, 1 - (self.now() - self.last_request)))
            self.last_request = self.now()
            headers["Authorization"] = f"Bearer {token}"
        try:
            with self.opener.open(Request(url, headers=headers), timeout=15) as response:
                return response.read()
        except HTTPError as error:
            if error.code in (401, 403) and authenticated:
                raise CredentialsUnavailable(f"Upstox entitlement or token rejected ({error.code})") from None
            raise RequestFailed(f"Upstox GET failed ({error.code})") from None
        except OSError:
            raise RequestFailed("Upstox GET transport failed") from None

    def master(self):
        return json.loads(gzip.decompress(self._get("", authenticated=False)))

    def _data(self, path):
        payload = json.loads(self._get(path), parse_float=Decimal)
        if payload.get("status") != "success":
            raise RequestFailed("Upstox returned an unsuccessful response")
        return payload["data"]

    def candles(self, key, day=None):
        key = quote(key, safe="")
        if day is None:
            path = f"/v3/historical-candle/intraday/{key}/minutes/1"
        else:
            datetime.strptime(day, "%Y-%m-%d")
            path = f"/v3/historical-candle/{key}/minutes/1/{day}/{day}"
        return self._data(path)["candles"]

    def stream(self, keys):
        from websocket import create_connection
        from MarketDataFeedV3_pb2 import FeedResponse
        uri = self._data("/v3/feed/market-data-feed/authorize")["authorized_redirect_uri"]
        url = urlsplit(uri)
        if (url.scheme != "wss" or not url.hostname or url.username or url.password
                or not url.hostname.endswith((".upstox.com", ".upstox.net"))):
            raise RequestFailed("Unexpected WebSocket authority")
        connection = None
        try:
            connection = create_connection(uri, timeout=20, redirect_limit=0,
                                           sslopt={"cert_reqs": ssl.CERT_REQUIRED})
            connection.send_binary(json.dumps({"guid": str(uuid.uuid4()), "method": "sub",
                                               "data": {"mode": "full", "instrumentKeys": keys}})
                                   .encode())
            while True:
                frame = connection.recv()
                received = int(self.now())
                if received >= self.expires_at:
                    raise CredentialsUnavailable("Analytics Token expired")
                if not frame:
                    break
                message = FeedResponse.FromString(frame)
                yield received, decode_market(message)
        except CredentialsUnavailable:
            raise
        except Exception:
            raise RequestFailed("WebSocket disconnected or packet invalid") from None
        finally:
            if connection is not None:
                connection.close()



def positive(value):
    number = Decimal(str(value))
    return str(number.normalize()) if number.is_finite() and number > 0 else None


def decode_market(message):
    snapshots = {}
    for key, feed in message.feeds.items():
        if not feed.HasField("fullFeed") or not feed.fullFeed.HasField("marketFF"):
            continue
        full = feed.fullFeed.marketFF
        depth = []
        for level in full.marketLevel.bidAskQuote:
            bid, ask = positive(level.bidP), positive(level.askP)
            depth.append({"bid": bid if level.bidQ > 0 else None,
                          "bidSize": int(level.bidQ) if bid and level.bidQ > 0 else None,
                          "ask": ask if level.askQ > 0 else None,
                          "askSize": int(level.askQ) if ask and level.askQ > 0 else None})
        if not any(level["bid"] or level["ask"] for level in depth):
            depth = []
        snapshots[key] = {
            "exchangeTradeMs": int(full.ltpc.ltt) or None,
            "providerSnapshotMs": int(message.currentTs) or None,
            "price": positive(full.ltpc.ltp),
            "cumulativeVolume": int(full.vtt) if full.vtt > 0 else None,
            "oi": positive(full.oi),
            "oiExchangeTime": None,
            "depth": depth,
        }
    return snapshots


class Store:
    def __init__(self, conn, postgres=False):
        self.conn, self.postgres = conn, postgres

    def query(self, sql, args=()):
        return self.conn.execute(sql.replace("?", "%s") if self.postgres else sql, args)

    def transaction(self):
        return self.conn.transaction() if self.postgres else self.conn

    def initialize(self):
        for statement in Path(__file__).with_name("schema.sql").read_text().split(";"):
            if statement.strip():
                self.query(statement)
        self.conn.commit()

    def insert_bar(self, contract, start, observed, values):
        previous = self.query("""SELECT o,h,l,c,volume,revision,observed FROM falcon_stage_candle
             WHERE contract=? AND start_utc=? ORDER BY revision DESC LIMIT 1""",
                              (contract, start)).fetchone()
        if previous and (tuple(previous[:5]) == tuple(values) or observed < previous[6]):
            return
        self.query("INSERT INTO falcon_stage_candle VALUES (?,?,?,?,?,?,?,?,?)",
                   (contract, start, 1 if previous is None else previous[5] + 1,
                    observed, *values))

    def save_market(self, contract, received, packet):
        payload = json.dumps(packet, sort_keys=True, separators=(",", ":"))
        digest = hashlib.sha256(payload.encode()).hexdigest()
        self.query("""INSERT INTO falcon_frr_snapshot VALUES (?,?,?,?,?)
                      ON CONFLICT DO NOTHING""", (contract, digest, received, packet["providerSnapshotMs"], payload))

    def snapshot(self, contract, asof, max_age, source, enabled=True):
        if source not in ("SYNTHETIC", "UPSTOX_STAGING") or max_age <= 0:
            raise ValueError("Explicit source and positive freshness limit required")
        base = {"source": source, "contractId": contract, "cutoffUtc": asof}
        if not enabled:
            return dict(base, state="UNAVAILABLE", observation=None)
        row = self.query("""SELECT received_utc,packet FROM falcon_frr_snapshot
             WHERE contract=? AND received_utc<=?
             ORDER BY received_utc DESC, COALESCE(provider_ms,0) DESC, content_hash DESC LIMIT 1""", (contract, asof)).fetchone()
        if row is None:
            return dict(base, state="MISSING", observation=None)
        received, packet = row
        data = json.loads(packet)
        trade = data["exchangeTradeMs"]
        price_state = ("MISSING" if data["price"] is None else
                       "UNAVAILABLE" if trade is None or trade > asof*1000 else
                       "STALE" if asof-trade/1000 > max_age else "OBSERVED")
        states = {field: "OBSERVED" if data[field] else "MISSING"
                  for field in ("depth", "oi", "cumulativeVolume")}
        return dict(base, state="STALE" if asof-received > max_age else "OBSERVED",
                    receiptUtc=received, availabilityUtc=received,
                    fieldStates=dict(states, price=price_state), observation=data)

    def prune_snapshots(self, cutoff, approved=False):
        if not approved:
            raise ValueError("Explicit retention approval required")
        with self.transaction():
            return self.query("DELETE FROM falcon_frr_snapshot WHERE received_utc<?",
                              (cutoff,)).rowcount

    def last_oi(self, contract):
        row = self.query("""SELECT value FROM falcon_stage_oi
            WHERE contract=? ORDER BY observed_utc DESC LIMIT 1""", (contract,)).fetchone()
        return row[0] if row else None

    def rollup(self, contract, start, cutoff):
        rows = self.query("""SELECT start_utc,o,h,l,c,volume FROM falcon_stage_candle AS bar
            WHERE contract=? AND start_utc>=? AND start_utc<?
            AND revision=(SELECT MAX(revision) FROM falcon_stage_candle AS candidate
                WHERE candidate.contract=bar.contract AND candidate.start_utc=bar.start_utc
                AND candidate.observed<=?) ORDER BY start_utc""",
                          (contract, start, start+300, cutoff)).fetchall()
        if start % 300 or [r[0] for r in rows] != list(range(start, start+300, 60)):
            return None
        values = [list(map(Decimal, r[1:5])) for r in rows]
        return values[0][0], max(v[1] for v in values), min(v[2] for v in values), \
            values[-1][3], sum(r[5] for r in rows)


def contract_id(item):
    return f"UPSTOX:{item['asset_symbol']}:{item['expiry']}:{item['instrument_key']}"


def repair(provider, store, items, start, end, now, day=None):
    for item in items:
        key = contract_id(item)
        rows = provider.candles(item["instrument_key"], day)
        observed = int(now())
        available_end = min(end, observed // 60 * 60)
        seen = set()
        with store.transaction():
            for stamp, o, h, low, c, v, *_ in rows:
                ts = unix(stamp)
                if not start <= ts < available_end:
                    continue
                prices = list(map(lambda p: Decimal(str(p)), (o, h, low, c)))
                o, h, low, c = prices
                volume = Decimal(str(v))
                if (ts % 60 or ts in seen or not all(p.is_finite() and p > 0 for p in prices)
                        or not low <= min(o, c) <= max(o, c) <= h or not volume.is_finite()
                        or volume < 0 or volume != int(volume)):
                    raise ValueError("Invalid or duplicate REST candle")
                seen.add(ts)
                store.insert_bar(key, ts, observed,
                                 [str(p.normalize()) for p in prices] + [int(volume)])
        persisted = store.query("""SELECT DISTINCT start_utc FROM falcon_stage_candle
                          WHERE contract=? AND start_utc>=? AND start_utc<?""",
                                (key, start, available_end)).fetchall()
        yield key, len(set(range(start, available_end, 60)) - {p[0] for p in persisted})


def collect(provider, store, items, start, end, now=time.time, sleep=time.sleep,
            retries=4, repair_every=60, snapshot_retention=None):
    """Single-worker staging session. Reconcile REST at startup, after faults and periodically."""
    mapping = {item["instrument_key"]: contract_id(item) for item in items}
    attempt = 0
    gaps = {}
    while now() < end:
        try:
            gaps = dict(repair(provider, store, items, start, end, now))
            next_repair = now() + repair_every
            for received, values in provider.stream(list(mapping)):
                if received >= end:
                    break
                if received < start:
                    continue
                with store.transaction():
                    for instrument, value in values.items():
                        if instrument not in mapping:
                            continue
                        key = mapping[instrument]
                        if isinstance(value, dict):
                            store.save_market(key, received, value)
                            value = value.get("oi")
                        if value and Decimal(value).is_finite() and Decimal(value) > 0:
                            if store.last_oi(key) != value:
                                store.query("""INSERT INTO falcon_stage_oi VALUES (?,?,?)
                                    ON CONFLICT DO NOTHING""", (key, received, value))
                if now() >= next_repair:
                    gaps = dict(repair(provider, store, items, start, end, now))
                    if snapshot_retention is not None:
                        store.prune_snapshots(int(now()) - snapshot_retention, approved=True)
                    next_repair = now() + repair_every
            if now() < end:
                raise RequestFailed("Feed ended before the reviewed session close")
        except RequestFailed:
            if attempt >= retries:
                raise
            sleep(min(30, 2 ** attempt))
            attempt += 1
    return dict(repair(provider, store, items, start, end, now))


def connect_store():
    import psycopg
    return Store(psycopg.connect(os.environ["FALCON_DB_DSN"], sslmode="verify-full", autocommit=True), True)
