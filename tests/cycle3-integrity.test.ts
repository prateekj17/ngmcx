import assert from "node:assert/strict";
import {replayExposure, type Contract, type Session} from "../lib/exposure-replay";
import {capturedForecastFreshness} from "../lib/forecast-freshness";
import {parseEiaReport} from "../lib/eia-storage-report";

const now=Date.parse("2026-12-01T12:00:00Z");
assert.equal(capturedForecastFreshness("2026-11-30T10:00:00Z","2026-12-01T11:00:00Z",now).status,"STALE");
assert.equal(capturedForecastFreshness("2026-12-01T10:00:00Z","2026-12-01T09:00:00Z",now).status,"INVALID");
assert.equal(capturedForecastFreshness("2026-12-01T10:00:00Z","2026-12-01T11:00:00Z",now).status,"RECENT");

const eia=parseEiaReport(JSON.stringify({current_week:"2026-11-20",week_ago:"2026-11-13",year_ago:"2025-11-21",
 series:[{series_id:"png.nw2_epg0_swo_r48_bcf.w",unitsshort:"bcf",data:[["2026-11-20",4000],["2026-11-13",3998],["2025-11-21",3900]],
 calculated:{"5yr-avg":3810,net_change:3,implied_flow:1}}]}));
assert.deepEqual([eia.inventoryChangeBcf,eia.netChangeBcf,eia.impliedFlowBcf,eia.netChangeDeltaBcf],[2,3,1,1]);

const contracts:Contract[]=[{id:"A",product:"NG",expiry:"2026-12-03",units:100,source:"fixture"},
 {id:"B",product:"NG",expiry:"2027-01-04",units:100,source:"fixture"}];
const fill=(contract:string,price:number)=>({contract,price,costInr:10,source:"fixture"});
const session=(day:string,actions:Session["actions"],marks:Session["marks"]={}):Session=>({day,actions,marks,source:"fixture"});
const result=replayExposure(10000,contracts,[
 session("2026-12-01",[{kind:"OPEN",position:{id:"x",lots:1,side:1,fill:fill("A",100)}}],
   {A:{price:98,source:"fixture",marginPerLotInr:5000}}),
 session("2026-12-02",[{kind:"ROLL",positionId:"x",close:fill("A",105),open:fill("B",120)}],
   {B:{price:114,source:"fixture",marginPerLotInr:12000}}),
 session("2026-12-03",[]),
]);
assert.deepEqual(result.equity.map(day=>day.equityInr),[9790,9870,null]);
assert.equal(result.equity[1].marginShortfallInr,2130);
assert.equal(result.realizedInr,470);
assert.equal(result.observedDrawdownInr,210);
assert.equal(result.drawdownCoverage,"LOWER_BOUND");
assert.equal(result.unresolvedPositions[0].fill.contract,"B");
assert.equal(result.exceptions[0].reason,"MISSING_MARK");
assert.throws(()=>replayExposure(10000,contracts,[session("2026-12-03",
 [{kind:"OPEN",position:{id:"x",lots:1,side:1,fill:fill("A",100)}}])]));
