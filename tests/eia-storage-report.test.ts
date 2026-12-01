import assert from "node:assert/strict";
import { parseEiaReport } from "../lib/eia-storage-report";

// Lower 48 fields from EIA's 2026-11-25 release, excluding unrelated regions.
const release = {
  release_date: "2026-Nov-25 00:00:00",
  current_week: "2026-11-20",
  week_ago: "2026-11-13",
  year_ago: "2025-11-20",
  series: [{
    series_id: "png.nw2_epg0_swo_r48_bcf.w",
    unitsshort: "bcf",
    data: [["2026-11-20", 3858], ["2026-11-13", 3882], ["2025-11-20", 3937]],
    calculated: {"5yr-avg": 3778, net_change: -24},
  }],
};
const report = parseEiaReport("\uFEFF" + JSON.stringify(release));
assert.equal(report.fiveYearAverageBcf, 3778);
assert.equal(report.surplusBcf, 80);
assert.equal(report.netChangeBcf, -24);
assert.equal(report.publicationTime, null);
assert.throws(() => parseEiaReport(JSON.stringify({...release, current_week: "2026-02-30"})));
assert.throws(() => parseEiaReport(JSON.stringify({...release, series: [...release.series, ...release.series]})));
assert.throws(() => parseEiaReport(JSON.stringify({...release, series: [{...release.series[0], unitsshort: "mcf"}]})));

assert.throws(() => parseEiaReport(JSON.stringify({...release, series: [{...release.series[0], calculated:{"5yr-avg": 3778, net_change: -25}}]})), /does not reconcile/);
