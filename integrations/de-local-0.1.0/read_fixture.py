"""Local stdin/stdout JSON bridge for Product Engineering UAT."""
import json
import sys
from pathlib import Path

from adapter import Adapter

root = Path(__file__).resolve().parent
digest = (root / "FIXTURE_SHA256SUMS.txt").read_text().split()[0]
try:
    adapter = Adapter(root / "weekend.sqlite", digest)
    request = json.loads(sys.stdin.read(16385))
    operation = request.pop("operation")
    if operation == "contracts" and not request:
        answer = {"mode": "SYNTHETIC", "contracts": adapter.contracts}
    elif operation == "read":
        answer = adapter.read(**request)
    else:
        raise ValueError("INVALID_OPERATION")
    print(json.dumps(answer))
except (ValueError, TypeError, KeyError, AttributeError, OSError) as error:
    print(json.dumps({"error": str(error), "action": None}))
    sys.exit(2)
