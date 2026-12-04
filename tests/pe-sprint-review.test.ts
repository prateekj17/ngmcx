import assert from "node:assert/strict";
import test from "node:test";
import {notificationPreview,replayPaper,type PaperEvent,type PaperCorrection} from "../lib/paper-journal";
import {exportPaper,mergePaperHistory,restorePaper} from "../lib/paper-retention";
import {radarCoverage} from "../lib/radar-coverage";
import type {IntradaySeries} from "../lib/market-intelligence";

const start=Date.parse("2026-12-03T09:02:00+05:30");
const entry:PaperEvent={kind:"ENTRY",id:"entry",positionId:"p",at:start,lots:3,price:"300",
  costPerLot:"10",side:"LONG",contract:{product:"NATGASMINI",expiry:"2026-12-28"}};
const exit:PaperEvent={kind:"EXIT",id:"exit",positionId:"p",at:start+1,lots:2,price:"301",costPerLot:"15"};
const close:PaperEvent={...exit,id:"close",at:start+2,lots:1,price:"302"};
const correction:PaperCorrection={kind:"CORRECT",id:"c1",positionId:"p",at:start+3,targetId:"exit",
  supersedes:"exit",lots:2,price:"302",costPerLot:"15",reason:"Correct paper price"};

test("correction preserves original partial exit and replays a closed position",()=>{
  const closed=replayPaper([entry,exit,close,correction,correction]);
  assert.deepEqual(closed.events,[entry,exit,close,correction]);
  assert.deepEqual([closed.positions[0].remaining,closed.positions[0].realizedGross,closed.positions[0].realizedNet],[0,"1500","1425"]);
  assert.equal(replayPaper([entry,exit,correction]).positions[0].remaining,1);
  assert.equal(notificationPreview(closed.events,start+2).find(event=>event.id==="paper:exit")?.status,"PREVIEW");
  const preview=notificationPreview(closed.events,start+3);
  assert.equal(preview.find(event=>event.id==="paper:exit")?.status,"SUPERSEDED");
  assert.ok(preview.every(event=>event.delivery==="DISABLED"));
  const next={...correction,id:"c2",supersedes:"c1",at:start+4,price:"303"};
  assert.equal(replayPaper([...closed.events,next]).positions[0].realizedGross,"2000");
});

test("invalid targets, stale heads, conflict and hindsight repairs fail closed",()=>{
  const history=[entry,exit,close];
  assert.throws(()=>replayPaper([...history,{...correction,targetId:"unknown"}]),/target/);
  assert.throws(()=>replayPaper([...history,{...correction,positionId:"different"}]),/target/);
  assert.throws(()=>replayPaper([...history,correction,{...correction,id:"other"}]),/head/);
  assert.throws(()=>replayPaper([...history,correction,{...correction,price:"303"}]),/Conflicting/);
  assert.throws(()=>replayPaper([...history,{...correction,lots:3}]),/exceeds/);
  assert.throws(()=>replayPaper([...history,{...correction,at:start+1}]),/out of order/);
  assert.throws(()=>replayPaper([entry,{...exit,lots:4},correction]),/exceeds/);
});

test("versioned backup round-trips, rejects corruption, and preserves divergent or newer records",async()=>{
  const history=[entry,exit,close,correction];
  const archive=await exportPaper(history);
  assert.deepEqual(await restorePaper(archive),history);
  assert.deepEqual(mergePaperHistory([entry,exit],await restorePaper(archive)),history);
  assert.throws(()=>mergePaperHistory(history,[entry]),/existing/);
  assert.throws(()=>mergePaperHistory([entry,{...exit,price:"400"}],history),/existing/);
  const damaged=JSON.parse(archive);
  damaged.payload=damaged.payload.replace("Correct paper price","Changed");
  await assert.rejects(restorePaper(JSON.stringify(damaged)),/integrity/);
  const version=JSON.parse(archive);
  version.payload=version.payload.replace('"version":1','"version":9');
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(version.payload));
  version.sha256=Buffer.from(digest).toString("hex");
  await assert.rejects(restorePaper(JSON.stringify(version)),/version/);
});

test("coverage preserves exact per-contract cutoff, zero counts, exclusions and reviewed open",()=>{
  const open=start/1000;
  const cutoffMs=start+25*60000;
  const minuteStates=Array.from({length:25},(_,i)=>({start:open+i*60,state:[
    "ORDER_UNRESOLVED","MISSING","INVALID",
  ][i-5]??"OBSERVED"}));
  const bars1m=minuteStates.filter(row=>row.state==="OBSERVED").map(row=>({
    start:row.start,eventMs:row.start*1000,availabilityMs:row.start*1000+60000,
    receiptMs:row.start*1000+60000+(row.start===open+24*60?1:0),
    exact:{volume:row.start<open+5*60?"0":"9007199254740993"},
  }));
  const series={mode:"UPSTOX_HISTORICAL",source:"UPSTOX_STAGING",interfaceVersion:"frr04.1",
    contract:"UPSTOX:NATGASMINI:1798482300000:MCX_FO|1",cutoffMs,minuteStates,bars1m} as unknown as IntradaySeries;
  const reviewed={reviewedOpen:open,archiveStart:open,archiveEnd:open+26*60};
  assert.deepEqual(radarCoverage(series,reviewed,1),{complete:21,unresolved:1,missing:2,invalid:1,zeroVolume:5});
  assert.deepEqual(radarCoverage(series,reviewed,5),{complete:3,unresolved:1,missing:1,invalid:0,zeroVolume:1});
  assert.deepEqual(radarCoverage({...series,cutoffMs:cutoffMs+1},reviewed,5),
    {complete:4,unresolved:1,missing:0,invalid:0,zeroVolume:1});
  assert.equal(radarCoverage(series,{...reviewed,reviewedOpen:null},5),null);
  assert.equal(radarCoverage({...series,source:"SYNTHETIC"},reviewed,5),null);
  assert.deepEqual(radarCoverage(series,{...reviewed,archiveStart:open+60},5),
    {complete:2,unresolved:1,missing:1,invalid:0,zeroVolume:0});
});
