import assert from "node:assert/strict";
import test from "node:test";
import {assembleTerminal,frameHistory,guardian,internalPreviews,resolveContext,scenarios,type SyntheticResearchAdapter} from "../lib/research-terminal";
import {previewCutoff,terminalFixture} from "../lib/research-terminal-fixtures";
import {NO_TRADE} from "../lib/research-decision";

const [standard,jan,mini]=terminalFixture.catalog;
const input=terminalFixture.read(standard,previewCutoff);

test("selection is explicit and full scope is validated without rollover",()=>{
  assert.equal(resolveContext(terminalFixture.catalog,standard.product,null),null);
  assert.equal(resolveContext(terminalFixture.catalog,standard.product,"2027-02-01"),null);
  assert.equal(resolveContext([...terminalFixture.catalog,{...standard,instrument:"unexpected"}],standard.product,standard.expiry),null);
  assert.notEqual(standard.instrument,mini.instrument);
  for(const context of [{...standard,instrument:mini.instrument},{...standard,lotMultiplier:mini.lotMultiplier},
    {...standard,sessionId:"other-session"},{...standard,tick:"0.01"},{...standard,expiry:jan.expiry}])
    assert.equal(assembleTerminal(terminalFixture,context,previewCutoff),null);
  const mixed:SyntheticResearchAdapter={...terminalFixture,read:()=>({
    ...input,candles:[...input.candles,...terminalFixture.read(mini,previewCutoff).candles],
  })};
  assert.deepEqual(assembleTerminal(mixed,standard,previewCutoff),assembleTerminal(terminalFixture,standard,previewCutoff));
});

test("point-in-time mock joins, duplicates and correction order replay deterministically",()=>{
  const repeated:SyntheticResearchAdapter={...terminalFixture,read:()=>({
    ...input,observations:[...input.observations,...input.observations].reverse(),
    candles:[...input.candles,...input.candles].reverse(),
    ledger:[...input.ledger,...input.ledger].reverse(),
  })};
  const original=assembleTerminal(terminalFixture,standard,previewCutoff)!;
  assert.deepEqual(assembleTerminal(repeated,standard,previewCutoff),original);
  assert.deepEqual(original.events.map(row=>row.event.type),["EVIDENCE","EVIDENCE","EVIDENCE","CORRECTION"]);
  const beforeCorrection=assembleTerminal(terminalFixture,standard,input.ledger[3].recordedMs-1)!;
  assert.deepEqual(beforeCorrection.events.map(row=>row.event.type),["EVIDENCE","EVIDENCE","EVIDENCE"]);
  const lateContributor={...input.observations[0],clocks:{...input.observations[0].clocks,receiptMs:previewCutoff}};
  const late:SyntheticResearchAdapter={...terminalFixture,read:()=>({...input,observations:[lateContributor,...input.observations.slice(1)]})};
  assert.equal(assembleTerminal(late,standard,previewCutoff)?.events.length,0);
  assert.equal(assembleTerminal(late,standard,previewCutoff)?.candles.some(row=>row.id===input.candles[0].id),false);
});

test("quarantine cannot advance fixture receipts or establish qualified freshness",()=>{
  const view=assembleTerminal(terminalFixture,standard,previewCutoff)!;
  assert.equal(view.quarantined.length,1);
  assert.ok(view.fixtureLatestReceipt!<view.quarantined[0].clocks.receiptMs);
  assert.equal(view.qualifiedFreshness,"UNAVAILABLE");
  const rejectedOnly:SyntheticResearchAdapter={...terminalFixture,read:()=>({...input,observations:view.quarantined})};
  const rejected=assembleTerminal(rejectedOnly,standard,previewCutoff)!;
  assert.equal(rejected.fixtureLatestReceipt,null);
  assert.equal(rejected.candles.length,0);
  assert.equal(rejected.events.length,0);
  assert.equal(frameHistory(assembleTerminal(terminalFixture,jan,previewCutoff)!.candles,15).at(-1)?.state,"MISSING");
  assert.equal(frameHistory(assembleTerminal(terminalFixture,mini,previewCutoff)!.candles,60).at(-1)?.state,"UNRESOLVED");
});

test("Guardian disallows execution in all demo states and Connect stays internal",()=>{
  const gate=guardian({market:"COMPLETE",qualification:"UNACCEPTED",expiry:"RESTRICTED",events:"CAUTION",
    position:"RESTRICTED",portfolio:"RESTRICTED",maxLoss:"BREACHED",intents:"CONFLICT"},
  {version:"unapproved",acceptanceRef:null,maximumLoss:"10"});
  assert.equal(gate.decision,NO_TRADE);
  assert.equal(gate.action,null);
  assert.equal(gate.qualified,false);
  assert.ok(gate.reasons.some(item=>item.state==="CONFLICT"));
  const view=assembleTerminal(terminalFixture,standard,previewCutoff)!;
  for(const scenario of scenarios){
    assert.ok(internalPreviews(view,scenario).at(-1)?.message.endsWith(scenario));
    assert.equal(gate.action,null);
  }
});

test("fixture tape aggregates coherently and exposes independent market states",()=>{
  const standardView=assembleTerminal(terminalFixture,standard,previewCutoff)!;
  const minute=frameHistory(standardView.candles,1).slice(0,5);
  const five=frameHistory(standardView.candles,5)[0];
  assert.equal(five.ohlcv?.open,minute[0].ohlcv?.open);
  assert.equal(five.ohlcv?.close,minute.at(-1)?.ohlcv?.close);
  assert.equal(Number(five.ohlcv?.volume),minute.reduce((total,row)=>total+Number(row.ohlcv?.volume),0));
  assert.equal(standardView.market.openInterest.state,"SYNTHETIC");
  assert.equal(standardView.market.depth.state,"SYNTHETIC");
  const early=assembleTerminal(terminalFixture,standard,previewCutoff-60000)!;
  assert.equal(early.market.openInterest.state,"UNAVAILABLE");
  const janView=assembleTerminal(terminalFixture,jan,previewCutoff)!;
  assert.equal(janView.market.openInterest.state,"STALE");
  assert.equal(janView.market.openInterest.value,null);
  assert.equal(janView.market.depth.state,"UNAVAILABLE");
  const miniView=assembleTerminal(terminalFixture,mini,previewCutoff)!;
  assert.equal(miniView.market.openInterest.state,"UNAVAILABLE");
  assert.equal(miniView.market.depth.state,"STALE");
});
