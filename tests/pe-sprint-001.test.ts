import assert from "node:assert/strict";
import test from "node:test";
import {describeMovement} from "../lib/movement-observation";
import {notificationPreview,replayPaper,type PaperEvent} from "../lib/paper-journal";
import {intradayBars,type IntradaySeries,type PriceBar} from "../lib/market-intelligence";

const start=Date.parse("2026-12-03T09:02:00+05:30");
const rows=(closes:number[]):PriceBar[]=>closes.map((close,i)=>[new Date(start+i*60000).toISOString(),close,close,close,close,1]);

test("descriptive close path measures signed direction, duration and recovery",()=>{
  const path=rows([100,105,102,104,106,108]);
  const result=describeMovement(path,1);
  assert.deepEqual(result,{from:path[0][0],through:path[5][0],displacement:8,durationMinutes:5,
    velocity:1.6,pullbackDepth:3,recoveryMinutes:2});
  const down=describeMovement(rows([108,103,106,104,102,100]),1);
  assert.deepEqual([down?.displacement,down?.velocity,down?.pullbackDepth,down?.recoveryMinutes],[-8,-1.6,3,2]);
  assert.equal(describeMovement([path[0],path[2]],1),null);
  assert.equal(describeMovement(rows([100,105,102,103]),1)?.recoveryMinutes,null);
});

test("ten-minute chart is anchored to reviewed open and excludes missing constituents",()=>{
  const seconds=start/1000;
  const bars1m=Array.from({length:21},(_,i)=>({start:seconds+i*60,open:300+i,close:301+i,high:302+i,low:299+i,volume:10}));
  const series={bars1m,minuteStates:bars1m,fiveMinuteStates:[],bars5m:[]} as unknown as IntradaySeries;
  const session={archiveStart:seconds,archiveEnd:seconds+21*60,reviewedOpen:seconds};
  const candles=intradayBars(series,"10m",session);
  assert.deepEqual(candles[0],[new Date(start).toISOString(),300,311,299,310,100]);
  assert.equal(candles.length,2);
  assert.equal(intradayBars(series,"1m",session).length,21);
  assert.equal(intradayBars(series,"5m",session,true)[0][0],new Date(start).toISOString());
  assert.equal(intradayBars(series,"10m").length,0);
  assert.equal(intradayBars({...series,bars1m:series.bars1m.slice(1)},"10m",session).length,1);
});

const entry:PaperEvent={id:"entry",positionId:"a",at:start,kind:"ENTRY",contract:{product:"NATURALGAS",expiry:"2026-12-28"},
  side:"LONG",lots:3,price:"300.01",costPerLot:"25"};
const exit:PaperEvent={id:"exit",positionId:"a",at:start+1,kind:"EXIT",lots:2,price:"301.01",costPerLot:"30"};

test("exact paper replay handles partial Standard exit, Mini short, missing costs and duplicate IDs",()=>{
  const result=replayPaper([entry,exit,exit]);
  assert.deepEqual(result,replayPaper([entry,exit]));
  const [p]=result.positions;
  assert.deepEqual([p.remaining,p.openNotional,p.realizedGross,p.realizedNet],[1,"375012.5","2500","2390"]);
  const mini=replayPaper([{...entry,side:"SHORT",contract:{product:"NATGASMINI",expiry:"2027-01-25"}},exit,
    {...exit,id:"final",at:start+2,lots:1,price:"299.01",costPerLot:null}]).positions[0];
  assert.deepEqual([mini.remaining,mini.openNotional,mini.realizedGross,mini.realizedNet],[0,"0","-250",null]);
  assert.throws(()=>replayPaper([entry,exit,{...exit,lots:1}]),/Conflicting/);
  assert.throws(()=>replayPaper([entry,exit,{...exit,id:"over"}]),/exceeds/);
  assert.throws(()=>replayPaper([{...entry,price:"1e4"}]),/decimal/);
  assert.throws(()=>replayPaper([{...entry,price:"0"}]),/positive/);
});

test("manual assessment remains advisory and local notifications expire idempotently",()=>{
  const event:PaperEvent={id:"assessment",positionId:"a",at:start+2,kind:"ASSESS",
    assessment:{origin:"MANUAL",version:"manual-v1",state:"INVALID",reason:"Manual review"}};
  assert.equal(replayPaper([entry,event]).positions[0].remaining,3);
  assert.equal(notificationPreview([entry,exit],start).length,1);
  assert.deepEqual(notificationPreview([entry,entry],start+899999).map(x=>[x.status,x.delivery]),[["PREVIEW","DISABLED"]]);
  assert.deepEqual(notificationPreview([entry],start+900000).map(x=>x.status),["EXPIRED"]);
  assert.throws(()=>replayPaper([entry,{...event,assessment:{...event.assessment,version:"future"} as never}]),/Invalid/);
});
