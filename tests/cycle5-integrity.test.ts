import assert from "node:assert/strict";
import { replayDeterministicPaper,type FrozenPaperPolicy,type PublishedCalendar,type PublishedEvidence } from "../lib/deterministic-paper";
import { validateForward } from "../lib/forward-validation";

const date=(index:number)=>new Date(Date.UTC(2027,0,1+index)).toISOString().slice(0,10);
const expiry="2027-02-28";
const calendar:PublishedCalendar={source:"synthetic calendar fixture",contracts:[
 {id:"NG",product:"NATURALGAS",expiry,units:1250,flatBy:"2027-02-26",source:"fixture"},
],sessions:Array.from({length:30},(_,i)=>({day:date(i),contractIds:["NG"]}))};
const policy:FrozenPaperPolicy={frozenAt:"2026-12-02T00:00:00Z",
 protocolCommit:"ddb89dbffa21d2bcb5daade2701866959d6d3a4e",seed:17,initialCapitalInr:100000,
 lots:1,costInrPerLeg:10,capitalSource:"fixture",costSource:"fixture",calendarSha256:"b".repeat(64),firstEntryDay:date(21),lastEntryDay:date(25)};
const sample=():PublishedEvidence=>({sessions:calendar.sessions.map(({day})=>({day,source:"synthetic market fixture",
 quotes:[{contractId:"NG",day,symbol:"NATURALGAS",expiry,record:{
 Open:100,High:101,Low:99,Close:100,"Volume(Lots)":100,"Open Interest(Lots)":100,
 },mark:{price:100,marginPerLotInr:10000,source:"fixture",marginSource:"fixture"}}],
}))});
const evidence=sample();
const baseline=replayDeterministicPaper("always_long",policy,calendar,evidence);
const win=replayDeterministicPaper("winter_long",policy,calendar,evidence);
assert.equal(win.outcomes.length,5);
assert.deepEqual(win.outcomes.map(r=>r.reason),["FIFTH_SESSION_CLOSE",...Array(4).fill("POSITION_ALREADY_OPEN")]);
assert.equal(win.outcomes[0].exitDay,date(25));
assert.equal(win.base.realizedInr,-20);
assert.equal(win.stressed.realizedInr,-40);
assert.equal(win.base.unmatchedCandidates,0);
assert.ok(Object.isFrozen(win.outcomes[0]));

const dualTouch=sample();
Object.assign(dualTouch.sessions[21].quotes[0].record,{High:110,Low:90});
const stopped=replayDeterministicPaper("winter_long",policy,calendar,dualTouch);
assert.equal(stopped.outcomes[0].reason,"STOP_FIRST");
assert.equal(stopped.outcomes[0].exitDay,date(21));
assert.equal(stopped.base.realizedByDay[0].pnlInr,-3760);

const target=sample();
Object.assign(target.sessions[21].quotes[0].record,{High:109});
assert.equal(replayDeterministicPaper("winter_long",policy,calendar,target).outcomes[0].reason,"TARGET");

const expiryCalendar=structuredClone(calendar);
expiryCalendar.contracts[0].flatBy=date(23);
expiryCalendar.contracts[0].expiry=date(24);
expiryCalendar.contracts.push({...calendar.contracts[0],id:"NEXT"});
const expiryEvidence=sample();
for(let i=0;i<expiryEvidence.sessions.length;i++){
 const row=expiryEvidence.sessions[i].quotes[0];
 if(i<=24){row.expiry=date(24);}
 else{row.contractId="NEXT";expiryCalendar.sessions[i].contractIds=["NEXT"];}
}
const expiring=replayDeterministicPaper("winter_long",policy,expiryCalendar,expiryEvidence);
assert.equal(expiring.outcomes[0].reason,"PRE_EXPIRY_CLOSE");
assert.equal(expiring.outcomes[0].exitDay,date(23));
assert.equal(expiring.outcomes[3].reason,"EXPIRY_ENTRY_CUTOFF");

const pricesMissing=sample();
pricesMissing.sessions[23].quotes[0].record["Volume(Lots)"]=0;
const unresolved=replayDeterministicPaper("winter_long",policy,calendar,pricesMissing);
assert.equal(unresolved.outcomes[0].reason,"EXIT_SESSION_EVIDENCE_UNAVAILABLE");
assert.equal(unresolved.base.unresolvedPositions.length,1);

const missingCalendar=structuredClone(calendar);
missingCalendar.sessions.splice(22,1);
assert.throws(()=>replayDeterministicPaper("winter_long",policy,missingCalendar,sample()),/Incomplete/);
const missingQuote=sample();
missingQuote.sessions[22].quotes=[];
assert.throws(()=>replayDeterministicPaper("winter_long",policy,calendar,missingQuote),/Missing session or contract/);
const unauthorized=sample();
Object.assign(unauthorized.sessions[22],{actions:[{kind:"CLOSE"}]});
assert.throws(()=>replayDeterministicPaper("winter_long",policy,calendar,unauthorized),/Submitted fills or exits/);
assert.throws(()=>replayDeterministicPaper("winter_long",{...policy,lots:2},calendar,sample()),/sizing/);

const voidMargin=sample();
delete voidMargin.sessions[21].quotes[0].mark;
assert.ok(replayDeterministicPaper("winter_long",policy,calendar,voidMargin).fundingExceptions.length);

const audited={...policy,manifestSha256:"a".repeat(64)};
const omitted=structuredClone(win);
omitted.base.unmatchedCandidates=0;
assert.ok(validateForward(omitted,baseline,audited).reasons.some(r=>r.startsWith("Shared deterministic")));
assert.ok(!validateForward(win,baseline,audited).reasons.some(r=>r.startsWith("Shared deterministic")));
const differentFunding=replayDeterministicPaper("always_long",{...policy,initialCapitalInr:200000},calendar,evidence);
assert.ok(validateForward(win,differentFunding,audited).reasons.some(r=>r.startsWith("Shared deterministic")));
assert.ok(validateForward(unresolved,baseline,audited).reasons.some(r=>r.startsWith("Unresolved signal")));
