import assert from "node:assert/strict";
import {expirySeasonality,intradayBars,openingRange,technicalView,type IntradaySeries,type PriceBar} from "../lib/market-intelligence";

const start=1796182200;
const fixture={
  minuteStates:[{start,state:"OBSERVED"}],
  fiveMinuteStates:Array.from({length:14},(_,i)=>({start:start+i*300,state:"OBSERVED"})),
  bars5m:Array.from({length:14},(_,i)=>({start:start+i*300,open:300+i,high:305+i,low:298+i,close:302+i,volume:25})),
};
const read=(input:typeof fixture)=>input as unknown as IntradaySeries;
assert.equal(intradayBars(read(fixture),"5m").length,14);
assert.equal(intradayBars(read(fixture),"15m").length,4);
assert.deepEqual(intradayBars(read(fixture),"1h")[0].slice(1),[300,316,298,313,300]);
assert.deepEqual(openingRange(read(fixture)),{high:307,low:298});
const gap=read({...fixture,bars5m:fixture.bars5m.filter((_,i)=>i!==1)});
assert.equal(intradayBars(gap,"1h").length,0);
assert.equal(intradayBars(gap,"15m").length,3);
assert.equal(openingRange(gap),null);
assert.equal(openingRange(read({...fixture,minuteStates:[{start:start-60,state:"OBSERVED"}]})),null);
const gapped=technicalView(intradayBars(gap,"5m"),"5m");
assert.equal(gapped.rows[1].atr14,null);
assert.equal(gapped.rows[1].relativeVolume,null);
const daily:PriceBar[]=Array.from({length:22},(_,i)=>[new Date(Date.UTC(2026,10,i+1)).toISOString().slice(0,10),
  300+i,302+i,299+i,301+i,100]);
const dailyView=technicalView(daily,"1D");
assert.equal(dailyView.rows[13].rsi,null);
assert.equal(dailyView.rows[14].rsi,100);
assert.equal(dailyView.rows.at(-1)?.relativeVolume,1);
assert.equal(dailyView.rows.at(-1)?.vwap,null);
assert.equal(dailyView.resistance,322);
assert.equal(dailyView.rows.at(-1)?.atr14,3);
assert.equal(technicalView([...daily.slice(0,-1),["2026-11-22",321,332,320,330,150]],"1D").action,"Breakout above prior range");
assert.equal(technicalView([...daily.slice(0,-1),["2026-11-22",321,332,320,321,150]],"1D").action,"Bearish rejection at resistance");
assert.deepEqual(expirySeasonality([{expiry:"2025-12-25",bars:daily},{expiry:"2027-12-25",bars:daily}],"2026-12-28").map(x=>x.expiry),["2025-12-25"]);
