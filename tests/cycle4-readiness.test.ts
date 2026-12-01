import assert from "node:assert/strict";
import { availableVintages, weightedDegreeDays } from "../lib/factor-vintages";
import { replayStrategyExposure } from "../lib/strategy-exposure";
import { validateForward } from "../lib/forward-validation";
import type {Session} from "../lib/exposure-replay";

const observation={kind:"storage" as const,series:"lower-48",period:"2027-01-01",source:"fixture",vintage:"a",value:100};
const vintages=availableVintages([
 {...observation,availableAt:"2027-01-05T10:00:00Z"},
 {...observation,vintage:"b",value:95,availableAt:"2027-01-06T10:00:00Z"},
 {...observation,vintage:"c",availableAt:null},
],"2027-01-05T12:00:00Z");
assert.deepEqual([vintages.known[0].value,vintages.unknown,vintages.future],[100,1,1]);
assert.equal(weightedDegreeDays("weather_forecast",[
 {region:"east",kind:"weather_forecast",period:"2027-01-01",hdd:8,cdd:0},
], [{region:"west",weight:1,source:"fixture"}]),null);
assert.equal(weightedDegreeDays("weather_observed",[
 {region:"east",kind:"weather_observed",period:"2027-01-01",hdd:8,cdd:0},
 {region:"west",kind:"weather_observed",period:"2027-01-01",hdd:4,cdd:0},
], [{region:"east",weight:3,source:"fixture"},{region:"west",weight:1,source:"fixture"}])?.hdd,7);

const product="NATURALGAS";
const expiry="2027-02-26";
const date=(i:number)=>new Date(Date.UTC(2027,0,i+1)).toISOString().slice(0,10);
const rows=Array.from({length:24},(_,i)=>({symbol:product,expiry,day:date(i),record:{
 Open:100+i,High:101+i,Low:99+i,Close:100+i,"Volume(Lots)":100,"Open Interest(Lots)":100,
 execution_flag:"UNVERIFIED_EXECUTION",
}}));
const contracts=[{id:"fixture",product,expiry,units:100,source:"fixture"}];
const sessions:Session[]=[{day:date(20),source:"fixture",marks:{},actions:[]},
 {day:date(21),source:"fixture",marks:{fixture:{price:122,marginPerLotInr:1000,source:"fixture",marginSource:"fixture margin schedule"}},
 actions:[{kind:"OPEN",position:{id:"one",side:1,lots:1,fill:{contract:"fixture",price:121,costInr:10,source:"fixture"}}}]},
 {day:date(22),source:"fixture",marks:{},actions:[]}];
const replay=replayStrategyExposure("momentum_20",rows,10000,contracts,sessions);
assert.equal(replay.executedEntries,1);
assert.equal(replay.equity[1].unrealizedInr,100);
assert.equal(replay.equity[1].equityInr,10090);
assert.equal(replay.equity[1].requiredMarginInr,1000);
assert.equal(replay.equity[2].equityInr,null);
assert.equal(replay.unresolvedPositions.length,1);
const benchmark=replayStrategyExposure("always_long",rows,10000,contracts,sessions);
const evidence={protocolCommit:"ddb89dbffa21d2bcb5daade2701866959d6d3a4e",manifestSha256:"a".repeat(64),
 frozenAt:"2026-12-02T00:00:00Z",seed:17,initialCapitalInr:10000};
assert.equal(validateForward({base:replay,stressed:replay},{base:benchmark,stressed:benchmark},evidence).status,"CRITERIA_NOT_MET");
assert.throws(()=>validateForward({base:replay,stressed:replay},{base:benchmark,stressed:benchmark},
 {...evidence,frozenAt:"2027-02-01T00:00:00Z"}));
assert.throws(()=>replayStrategyExposure("momentum_20",rows,10000,
 [{...contracts[0],product:"NATGASMINI"}],sessions));
