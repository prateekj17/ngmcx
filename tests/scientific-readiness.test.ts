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
  assert.deepEqual(quantAssessmentGate({schema:"falcon-quant-assessment.v1",action:"EXIT",contract:c,
    positionId:"paper",cutoffMs:fixtureCutoff,featureDigest:featureFixture.provenance.inputSha256,
    policyVersion:"unaccepted",evidence:featureFixture.inputs}),
  {status:"DISABLED",action:null,reason:"Independent Quant and Product action-policy acceptance required"});
});
