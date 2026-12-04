from pathlib import Path
from statistics import median, quantiles
from time import perf_counter

from adapter import Adapter
from test_adapter import BASE, DEC

adapter = Adapter("weekend.sqlite", Path("FIXTURE_SHA256SUMS.txt").read_text().split()[0])
args = dict(cutoff_ms=BASE + 20_000_000, stale_after_ms=60000,
            start_ms=BASE, end_ms=BASE + 20_000_000, limit=100)
cursor = None
for label in ("initial page", "empty incremental refresh"):
    timings = []
    for _ in range(200):
        start = perf_counter()
        result = adapter.read(DEC, **args, cursor=cursor)
        timings.append((perf_counter() - start) * 1000)
    print(f"{label}: rows={len(result['changes'])}, n=200, "
          f"median={median(timings):.3f} ms, p95={quantiles(timings, n=20)[18]:.3f} ms")
    while result["has_more"]:
        result = adapter.read(DEC, **args, cursor=result["cursor"])
    cursor = result["cursor"]
