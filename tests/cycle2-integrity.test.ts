import assert from "node:assert/strict";
import { forecastFreshness } from "../lib/forecast-freshness";
import { measureEventHorizons, type MarketEvent } from "../lib/event-impact";

const issue="2026-11-25T17:00:00Z";
const issueTime=Date.parse(issue);
assert.deepEqual(forecastFreshness(issue,issueTime+86400000),{status:"RECENT",ageHours:24});
assert.equal(forecastFreshness(issue,issueTime+86400001).status,"STALE");
assert.equal(forecastFreshness(issue,issueTime-1000).status,"INVALID");
assert.equal(forecastFreshness("2026-11-25",issueTime).status,"INVALID");

const release:MarketEvent={id:"test-eia",kind:"storage",source:"fixture",contract:"MCX:TEST",availableAt:issue};
const marks=[[-1,100],[4,103],[5,105],[15,106],[30,107],[60,108]].map(([minutes,price])=>{
  const at=new Date(issueTime+minutes*60000).toISOString();
  return {contract:release.contract,at,availableAt:at,price};
});
const results=measureEventHorizons(release,marks,"2026-11-25T18:00:00Z",[
  {...release,id:"overlap",kind:"weather",availableAt:"2026-11-25T17:28:00Z"},
]);
assert.deepEqual(results.map(result=>result.status),Array(4).fill("OBSERVED_ASSOCIATION"));
assert.deepEqual(results.map(result=>Math.round(result.returnPct!)),[5,6,7,8]);
assert.deepEqual(results.map(result=>result.overlappingEventIds),[[],[],["overlap"],["overlap"]]);
assert.equal(measureEventHorizons(release,marks.slice(0,2),"2026-11-25T18:00:00Z",[])[1].status,"MISSING_WINDOW_MARK");
