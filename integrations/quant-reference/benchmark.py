"""Research-only, synthetic-tested point-in-time parity reference."""
from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal


@dataclass(frozen=True)
class InstrumentMap:
    mcx_id: str
    ny_id: str
    delivery: str
    ny_delivery: str
    effective_at: datetime
    end_at: datetime
    published_at: datetime
    source_version: str


@dataclass(frozen=True)
class Observation:
    kind: str
    instrument: str
    event: datetime
    available: datetime
    received: datetime
    price: Decimal
    unit: str
    revision: int
    source_id: str


def utc(time):
    if not isinstance(time,datetime) or time.utcoffset() != timedelta(0):
        raise ValueError("Expected timezone-aware UTC time")


def select(rows, instrument, kind, unit, cutoff, max_age):
    matches = []
    keys = set()
    for row in rows:
        if (row.instrument,row.kind) != (instrument,kind):
            continue
        for stamp in (row.event,row.available,row.received):
            utc(stamp)
        if row.event > row.available or row.available > row.received:
            raise ValueError("Invalid publication order")
        if row.received > cutoff:
            continue
        if row.unit != unit or not row.price.is_finite() or row.price <= 0 or not row.source_id:
            raise ValueError("Invalid observation")
        key = row.event,row.revision
        if key in keys:
            raise ValueError("Duplicate event/revision")
        keys.add(key)
        matches.append(row)
    if not matches:
        raise ValueError("Missing as-of observation")
    best = max(matches,key=lambda r:(r.event,r.revision))
    if cutoff-best.event > max_age:
        raise ValueError("Stale observation")
    return best


def reference(mapping, rows, cutoff, max_age, max_skew, kind="QUOTE_MID"):
    utc(cutoff)
    for stamp in (mapping.effective_at,mapping.end_at,mapping.published_at):
        utc(stamp)
    if (mapping.delivery != mapping.ny_delivery or not mapping.source_version
            or not mapping.effective_at <= cutoff < mapping.end_at
            or mapping.published_at > cutoff):
        raise ValueError("Unverified or mismatched delivery mapping")
    if max_age < timedelta(0) or max_skew < timedelta(0):
        raise ValueError("Invalid age/skew limits")
    if kind not in ("QUOTE_MID","MARK"):
        raise ValueError("Unsupported reference type")
    gas = select(rows,mapping.ny_id,kind,"USD/MMBtu",cutoff,max_age)
    fx = select(rows,"USDINR",kind,"INR/USD",cutoff,max_age)
    mcx = select(rows,mapping.mcx_id,kind,"INR/MMBtu",cutoff,max_age)
    times = [r.event for r in (gas,fx,mcx)]
    if max(times)-min(times) > max_skew:
        raise ValueError("Cross-leg time skew")
    value = gas.price*fx.price
    return {"reference_inr_mmbtu":value,"basis_inr_mmbtu":mcx.price-value,
            "basis_pct":Decimal(100)*(mcx.price/value-1),
            "input_sources":tuple(r.source_id for r in (gas,fx,mcx)),
            "map_source":mapping.source_version,"as_of":cutoff}
