import assert from "node:assert/strict";
import test from "node:test";
import {createHash} from "node:crypto";
import {parents,quantAssessmentGate,syntheticOperationsView,syntheticScientificView,type ScientificFixture} from "../lib/scientific-readiness";
import {featureFixture,fixtureCutoff,operationsFixture} from "../lib/scientific-readiness-fixtures";

const c=featureFixture.contract;
const run=(fixture:ScientificFixture)=>syntheticScientificView(fixture,c,fixtureCutoff);
const digest=(items:ScientificFixture["inputs"])=>createHash("sha256").update(JSON.stringify(items)).digest("hex");

test("eight parents and an exact synthetic feature with enrollment blocked",()=>{
  assert.equal(new Set(parents.map(x=>x.id)).size,8);
  const result=run(featureFixture);
  assert.equal(result.state,"SYNTHETIC_ONLY");
  assert.equal(result.features[0].decimal,"131.00");
  assert.equal(result.qualification,"BLOCKED");
  assert.equal(syntheticScientificView(featureFixture,{...c,expiry:"2027-01-25"},fixtureCutoff).state,"UNAVAILABLE");
  assert.equal(syntheticScientificView(featureFixture,{...c,tick:"0.01"},fixtureCutoff).state,"UNAVAILABLE");
  assert.equal(syntheticScientificView(featureFixture,c,fixtureCutoff-1).state,"UNAVAILABLE");
  assert.equal(run({...featureFixture,provenance:{...featureFixture.provenance,source:"UPSTOX_STAGING" as never}}).state,"UNAVAILABLE");
});

test("later observations cannot contaminate earlier digest, revisions and feature eligibility",()=>{
  const first=featureFixture.inputs[0];
  const future={...first,receiptMs:fixtureCutoff+1,availableMs:-1};
  assert.deepEqual(run({...featureFixture,inputs:[first,future]}),run(featureFixture));
  const ambiguous=[first,{...first,receiptMs:first.receiptMs+1}];
  assert.equal(run({...featureFixture,inputs:ambiguous,provenance:{...featureFixture.provenance,inputSha256:digest(ambiguous)}}).state,"UNAVAILABLE");
  assert.equal(run({...featureFixture,inputs:[{...first,receiptMs:first.receiptMs+1}]}).state,"UNAVAILABLE");
  const wrong=[{...first,contractId:"OTHER"}];
  assert.equal(run({...featureFixture,inputs:wrong,provenance:{...featureFixture.provenance,inputSha256:digest(wrong)}}).state,"UNAVAILABLE");
  assert.equal(run({...featureFixture,features:[{...featureFixture.features[0],inputIds:["unseen"]}]}).state,"UNAVAILABLE");
});

test("operational fixture cannot qualify live and Navigator stays disconnected",()=>{
  assert.equal(syntheticOperationsView(operationsFixture,fixtureCutoff)?.freshness,"STALE");
  assert.equal(syntheticOperationsView(operationsFixture,operationsFixture.observation!.receiptMs-1)?.observation,null);
  assert.equal(syntheticOperationsView({...operationsFixture,source:"LOCAL" as never},fixtureCutoff),null);
  const observation=operationsFixture.observation!;
  assert.equal(syntheticOperationsView({...operationsFixture,observation:{...observation,availableMs:-1}},fixtureCutoff)?.quarantine[0].reason,"INVALID_CLOCK");
  assert.deepEqual(syntheticOperationsView({...operationsFixture,observation:{...observation,receiptMs:fixtureCutoff+1,availableMs:-1}},fixtureCutoff),
    syntheticOperationsView({...operationsFixture,observation:null},fixtureCutoff));
  assert.deepEqual(quantAssessmentGate({schema:"falcon-quant-assessment.v1",action:"EXIT",contract:c as never,
    positionId:"paper",cutoffMs:fixtureCutoff,featureDigest:featureFixture.provenance.inputSha256,
    policyVersion:"unaccepted",evidence:featureFixture.inputs}),
  {status:"DISABLED",action:null,reason:"Independent Quant and Product action-policy acceptance required"});
});

function withInputs(rows:unknown[]){
  return {...featureFixture,inputs:rows,provenance:{
    ...featureFixture.provenance,inputSha256:createHash("sha256").update(JSON.stringify(rows)).digest("hex"),
  }};
}

test("partial observations and malformed duplicates are audited and fail closed",()=>{
  const first=featureFixture.inputs[0];
  const input=withInputs([first,{id:first.id,contractId:first.contractId,source:"SYNTHETIC"},null]);
  const result=syntheticScientificView(input,c,fixtureCutoff);
  assert.deepEqual(result.features,[]);
  assert.equal(result.quarantine.filter(row=>row.reason==="DUPLICATE_IDENTITY").length,2);
  assert.ok(result.quarantine.some(row=>row.reason==="MALFORMED_OBSERVATION"&&row.visibleIndex===2));
  assert.ok(result.quarantine.some(row=>row.reason==="INVALID_CLOCK"&&row.visibleIndex===1));
  assert.ok(result.quarantine.some(row=>row.reason==="EVIDENCE_UNAVAILABLE"));
  assert.equal(syntheticScientificView(null,c,fixtureCutoff).quarantine[0].reason,"INVALID_ENVELOPE");
});

test("wrong expiry, lot units and genuine-spec substitution fail closed",()=>{
  const authoritative={...c,schema:"falcon-mcx-contract-specification.v1",authority:"MCX",specificationVersion:"review-only"};
  for(const contract of [{...c,expiry:"2027-01-25"},{...c,lotUnits:c.lotUnits+1},authoritative]){
    assert.equal(syntheticScientificView(featureFixture,contract,fixtureCutoff).quarantine[0].reason,"CONTRACT_MISMATCH");
  }
  assert.equal(syntheticScientificView({...featureFixture,contract:authoritative},authoritative,fixtureCutoff).state,"UNAVAILABLE");
});

test("impossible clocks, conflicting revisions, and partial feature evidence are explicit",()=>{
  const first=featureFixture.inputs[0];
  const revision={...first,revisionKey:"bar-1",revisionOrder:1};
  for(const rows of [
    [{...first,availableMs:first.eventMs-1}],
    [{...first,receiptMs:first.availableMs-1}],
    [{...first,receiptMs:"1796270460000"}],
  ]){
    const result=syntheticScientificView(withInputs(rows),c,fixtureCutoff);
    assert.ok(result.quarantine.some(row=>row.reason==="INVALID_CLOCK"));
    assert.deepEqual(result.features,[]);
  }
  const result=syntheticScientificView(withInputs([revision,{...revision,id:"different-id"}]),c,fixtureCutoff);
  assert.equal(result.quarantine.filter(row=>row.reason==="CONFLICTING_REVISION").length,2);
  assert.deepEqual(result.features,[]);
  const incomplete=run({...featureFixture,features:[{...featureFixture.features[0],inputIds:[first.id,"missing"]}]});
  assert.deepEqual(incomplete.features,[]);
  assert.equal(incomplete.quarantine[0].reason,"EVIDENCE_UNAVAILABLE");
});

test("future malformed input leaves both feature output and audit identical at the earlier cutoff",()=>{
  const first=featureFixture.inputs[0];
  const future=[
    {receiptMs:fixtureCutoff+1,id:first.id,source:"UNTRUSTED"},
    {availableMs:fixtureCutoff+1,receiptMs:null,revisionOrder:-1},
    {eventMs:fixtureCutoff+1,id:first.id,availableMs:-10},
  ];
  assert.deepEqual(run({...featureFixture,inputs:[...future,first]} as never),run(featureFixture));
  const rejected=syntheticScientificView(withInputs([{...first,receiptMs:Number.POSITIVE_INFINITY}]),c,fixtureCutoff);
  assert.equal(rejected.quarantine[0].reason,"INVALID_CLOCK");
});

test("all direct Navigator actions remain disabled for plausible and malformed inputs",()=>{
  for(const action of ["HOLD","REDUCE","PROTECT","EXIT"]){
    assert.deepEqual(quantAssessmentGate({schema:"falcon-quant-assessment.v1",action,status:"AUTHORIZED",approved:true} as never),
      quantAssessmentGate());
  }
  assert.equal(quantAssessmentGate(null as never).action,null);
});
