"""Optimized-server smoke checks against a loopback-only fixture deployment."""
import concurrent.futures
import sys
import urllib.error
import urllib.request

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4399
assert 1024 <= PORT <= 65535
BASE = f"http://127.0.0.1:{PORT}"
PAGES = ("/", "/intelligence", "/research-edition", "/directional-research", "/market-events", "/storage",
         "/storage-intelligence", "/weather", "/weather-intelligence", "/supply-demand", "/lab", "/vault", "/manual-workspace", "/markets", "/opportunity-scanner", "/positioning", "/risk", "/journal")
GET_PROTECTED = (
    "/api/cron/storage", "/api/refresh", "/api/vault/audit", "/api/weather/revisions",
    "/api/vault/mcx", "/api/vault/mcx-history", "/api/vault/nymex-history",
    *(f"/api/research/{name}" for name in ("bt01", "bt01b", "g02", "global1", "horizon",
                                          "lab", "lab2", "lab3", "lab4", "replay")),
)
POST_PROTECTED = tuple(f"/api/vault/{name}" for name in
                       ("cot", "fundamentals", "global", "mcx-history", "mcx",
                        "nymex-history", "storage", "weather"))


def get(path, method="GET", bad_token=False):
    headers = {"Authorization":"Bearer deliberately-invalid"} if bad_token else {}
    request = urllib.request.Request(BASE + path, method=method, headers=headers)
    try:
        with urllib.request.urlopen(request, timeout=12) as response:
            return response.status, response.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()


with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
    for path, (status, body) in zip(PAGES, pool.map(get, PAGES)):
        assert status == 200, (path, status)
        if path in ("/", "/research-edition", "/directional-research"):
            assert "NO TRADE — EDGE INSUFFICIENT".encode() in body

checks = [*((path, "GET") for path in GET_PROTECTED), *((path, "POST") for path in POST_PROTECTED)]
for path, method in checks:
    for invalid in (False, True):
        status, _ = get(path, method, invalid)
        assert status == 401, (path, method, invalid, status)
print(f"{len(PAGES)} pages returned HTTP 200; {len(checks)} protected method/routes rejected absent and invalid auth.")
