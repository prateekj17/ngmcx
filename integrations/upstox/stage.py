"""Explicitly approved, single-writer staging entry point."""
import argparse
import os
import time
from pathlib import Path

from adapter import (CredentialsUnavailable, RequestFailed, Upstox, collect,
                     connect_store, discover, unix)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--open", required=True, help="Reviewed session open with UTC offset")
    parser.add_argument("--close", required=True, help="Reviewed session close with UTC offset")
    parser.add_argument("--approval-id", required=True, help="Recorded internal staging approval")
    args = parser.parse_args()
    if (os.getenv("FALCON_ALLOW_UPSTOX_STAGING") != "yes"
            or not args.approval_id.strip()):
        parser.error("Explicit staging approval and runtime opt-in required")
    start, end = unix(args.open), unix(args.close)
    if start % 60 or end % 60 or not start <= time.time() < end or end - start > 16*3600:
        parser.error("Expected a reviewed current MCX session, bounded to 16 hours")
    if not os.getenv("FALCON_UPSTOX_CLOUD_APPROVAL", "").strip():
        parser.error("Written cloud-use approval reference required")
    retention = int(os.environ["FALCON_SNAPSHOT_RETENTION_SECONDS"])
    if retention <= 0:
        parser.error("Positive licensed snapshot retention required")
    provider = Upstox(Path(os.environ["FALCON_UPSTOX_TOKEN_FILE"]),
                      unix(os.environ["FALCON_UPSTOX_TOKEN_EXPIRES"]))
    try:
        items = discover(provider.master(), int(time.time()))
        store = connect_store()
        try:
            store.initialize()
            gaps = collect(provider, store, items, start, end, snapshot_retention=retention)
            print(f"Session finished. Missing or unclassified minutes per contract: {list(gaps.values())}")
        finally:
            store.conn.close()
    except (CredentialsUnavailable, RequestFailed) as error:
        parser.exit(2, f"{error}\n")
    except Exception:
        parser.exit(2, "Staging failed. Check reviewed configuration and source schema.\n")


if __name__ == "__main__":
    main()
