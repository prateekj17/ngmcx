"""Inventory official MCXCCL futures price parameters, without estimating margin."""
import argparse
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from decimal import Decimal
from datetime import datetime
from pathlib import Path
from zipfile import ZipFile

PRODUCTS = ("NATURALGAS", "NATGASMINI")


def inspect(path, expected):
    archive_hash = hashlib.sha256(path.read_bytes()).hexdigest()
    if archive_hash != expected:
        raise ValueError("SPAN archive checksum mismatch")
    with ZipFile(path) as archive:
        items = archive.infolist()
        if len(items) != 1 or items[0].file_size > 20 * 1024 * 1024:
            raise ValueError("Unexpected SPAN member count or size")
        match = re.fullmatch(r"MCXRPF-(\d{8})-\d{4}-\d{2}-[A-Z]\.spn", items[0].filename)
        if not match:
            raise ValueError("Unexpected SPAN member name")
        file_day = datetime.strptime(match[1], "%Y%m%d").date().isoformat()
        payload = archive.read(items[0])
    if b"<!DOCTYPE" in payload.upper() or b"<!ENTITY" in payload.upper():
        raise ValueError("Unexpected XML entity declaration")
    root = ET.fromstring(payload)
    if root.tag != "spanFile":
        raise ValueError("Unrecognized SPAN root")
    rows = []
    seen = set()
    for family in root.iter("futPf"):
        product = family.findtext("pfCode")
        if product not in PRODUCTS:
            continue
        if family.findtext("currency") != "INR":
            raise ValueError("Unexpected product currency")
        for futures in family.findall("fut"):
            expiry = datetime.strptime(futures.findtext("pe", ""), "%Y%m%d").date().isoformat()
            price = Decimal(futures.findtext("p", "NaN"))
            if not price.is_finite() or price <= 0 or (product, expiry) in seen:
                raise ValueError("Invalid or duplicated risk reference")
            seen.add((product, expiry))
            rows.append(dict(product=product, expiry=expiry, risk_parameter_p_inr=str(price)))
    if {r["product"] for r in rows} != set(PRODUCTS):
        raise ValueError("Incomplete requested product set")
    return dict(status="RISK_PARAMETER_REFERENCES_ONLY", file_day=file_day, archive_sha256=archive_hash,
                member=items[0].filename, member_sha256=hashlib.sha256(payload).hexdigest(), rows=rows)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("sha256")
    args = parser.parse_args()
    print(json.dumps(inspect(args.archive, args.sha256), indent=2))
