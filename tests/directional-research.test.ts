import assert from "node:assert/strict";
import {replayDeterministicPaper,type FrozenPaperPolicy,type PublishedCalendar,type PublishedEvidence} from "../lib/deterministic-paper";
import {riskGate,type RiskInput} from "../lib/risk-gate";
import {runG02,type ClosedStrategyTrade} from "../lib/g02-research";

const day=(i:number)=>new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10);
const expiry="2027-02-28";
const policy:FrozenPaperPolicy={frozenAt:"2026-12-03T00:00:00Z",
 protocolCommit:"ddb89dbffa21d2bcb5daade2701866959d6d3a4e",seed:17,
 initialCapitalInr:100000,lots:1,costInrPerLeg:10,capitalSource:"fixture",costSource:"fixture",
 calendarSha256:"b".repeat(64),firstEntryDay:day(21),lastEntryDay:day(25)};

for(const [product,units] of [["NATURALGAS",1250],["NATGASMINI",250]] as const){
 const calendar:PublishedCalendar={source:"fixture",contracts:[
   {id:"NG",product,expiry,units,flatBy:"2027-02-26",source:"fixture"},
 ],sessions:Array.from({length:30},(_,i)=>({day:day(i),contractIds:["NG"]}))};
 function sample():PublishedEvidence {
   return {sessions:calendar.sessions.map(({day},i)=>{
     const price=200-Math.min(i,21);
     return {day,source:"fixture",quotes:[{contractId:"NG",day,symbol:product,expiry,record:{
       Open:price,High:price+1,Low:price-1,Close:price,"Volume(Lots)":100,"Open Interest(Lots)":100,
       execution_flag:"UNVERIFIED_EXECUTION",
     },mark:{price,marginPerLotInr:10000,source:"fixture",marginSource:"fixture"}}]};
   })};
 }
 const quote=(test:PublishedEvidence,i:number)=>test.sessions[i].quotes[0].record;
 const run=(evidence:PublishedEvidence)=>replayDeterministicPaper("momentum_20",policy,calendar,evidence);
 const stopped=sample();
 // Both stop and target touched. The adverse short stop wins.
 Object.assign(quote(stopped,21),{High:185,Low:170});
 const loss=run(stopped);
 assert.equal(loss.outcomes[0].reason,"STOP_FIRST");
 assert.equal(loss.base.realizedByDay[0].pnlInr,-3*units-10);
 assert.equal(loss.stressed.realizedByDay[0].pnlInr,-3*units-20);

 const target=sample();
 Object.assign(quote(target,21),{Low:170});
 const profit=run(target);
 assert.equal(profit.outcomes[0].reason,"TARGET");
 assert.equal(profit.base.realizedByDay[0].pnlInr,6*units-10);

 const adverseGap=sample();
 Object.assign(quote(adverseGap,22),{Open:190,High:191,Low:189,Close:190});
 const gapLoss=run(adverseGap);
 assert.equal(gapLoss.outcomes[0].reason,"STOP_GAP");
 assert.equal(gapLoss.base.realizedByDay[0].pnlInr,-11*units-10);
 const favorableGap=sample();
 Object.assign(quote(favorableGap,22),{Open:166,High:168,Low:165,Close:166});
 const capped=run(favorableGap);
 assert.equal(capped.outcomes[0].reason,"TARGET_GAP_CAPPED");
 assert.equal(capped.base.realizedByDay[0].pnlInr,6*units-10);

 const underfunded=sample();
 underfunded.sessions[21].quotes[0].mark!.marginPerLotInr=99990;
 const fundedCheck=run(underfunded);
 assert.ok(fundedCheck.fundingExceptions.some(x=>x.day===day(21)));
 const noMargin=sample();
 delete noMargin.sessions[21].quotes[0].mark!.marginSource;
 assert.ok(run(noMargin).fundingExceptions.some(x=>x.day===day(21)));

 const bars=sample().sessions.flatMap(s=>s.quotes);
 function collect(side:"LONG"|"SHORT"|"COMBINED"){
   const trades:ClosedStrategyTrade[]=[];
   runG02(bars,[],[],"FIXED_HYPOTHESES","LEGACY",undefined,undefined,undefined,
     trade=>trades.push(trade),undefined,{side,product,includeBearishHypotheses:true,horizon:5});
   return trades;
 }
 assert.ok(collect("SHORT").some(t=>t.strategy==="always_short"));
 assert.ok(collect("SHORT").every(t=>t.side===-1&&t.symbol===product));
 assert.ok(collect("LONG").every(t=>t.side===1&&t.symbol===product));
 assert.ok(collect("COMBINED").some(t=>t.side===1));
 assert.ok(collect("COMBINED").some(t=>t.side===-1));
}

const risk:RiskInput={equity:10_000_000,availableMargin:30_000,dailyLoss:0,openRisk:0,entry:100,stop:104,
 target:90,lotUnits:1250,feePerLotSide:0,slippage:0,marginFraction:.2,priorVolume:1000,priorOI:1000,
 minVolume:1,minOI:1,maxParticipation:.05,maxLots:10,validated:false,researchOnly:true,fresh:true,executionEvidence:"REVIEWED"};
assert.equal(riskGate(risk).lots,1);
assert.equal(riskGate({...risk,lotUnits:250}).lots,6);
assert.equal(riskGate({...risk,lotUnits:250,availableMargin:4999}).reason,"RISK_OR_MARGIN_LIMIT");
assert.equal(riskGate({...risk,stop:99}).reason,"INVALID_LEVELS");
assert.equal(riskGate({...risk,slippage:1}).reason,"INSUFFICIENT_NET_REWARD");
assert.equal(riskGate({...risk,researchOnly:false}).reason,"UNVALIDATED_STRATEGY");
