import {createHash} from "node:crypto";
import type {OperationalFixture,ScientificFixture} from "./scientific-readiness";
const opening=Date.parse("2026-12-03T09:00:00+05:30");
export const fixtureCutoff=opening+31*60000;
const inputs:ScientificFixture["inputs"]=[{id:"example-orb-range",contractId:"MCX:NATURALGAS:2026-12-28:MCX_FO|100",source:"SYNTHETIC",
  eventMs:opening+30*60000,availableMs:opening+30*60000,receiptMs:opening+30*60000+1}];
export const featureFixture:ScientificFixture={
  schema:"falcon-science.fixture.v1",
  contract:{schema:"falcon-mcx-contract.fixture.v1",product:"NATURALGAS",expiry:"2026-12-28",instrument:"MCX_FO|100",
    id:"MCX:NATURALGAS:2026-12-28:MCX_FO|100",tick:"0.10",lotUnits:1250},
  provenance:{source:"SYNTHETIC",session:"2026-12-03",calendarVersion:"example-v1",
    reviewedOpenMs:opening,reviewedCloseMs:opening+8*3600000,inputSha256:createHash("sha256").update(JSON.stringify(inputs)).digest("hex"),engineVersion:"0.1.0-review"},
  cutoffMs:fixtureCutoff,
  inputs,
  features:[{parent:"ORB",id:"opening-range-high",decimal:"131.00",operatorVersion:"example-v1",inputIds:["example-orb-range"]}],
};
export const operationsFixture:OperationalFixture={
  schema:"falcon-operations.fixture.v1",source:"SYNTHETIC",collectorVersion:"fixture-v1",
  observation:{id:"fixture-observation",eventMs:fixtureCutoff-180000,availableMs:fixtureCutoff-175000,receiptMs:fixtureCutoff-174000},
  connection:"DISCONNECTED",recovery:"RECOVERING",missing:2,unresolved:1,sourceClockRejections:1,freshnessLimitMs:60000,
};


// An isolated review fixture demonstrates the rejection of both copies of a repeated identity.
const repeatedInputs=[...inputs,...inputs];
export const quarantineFixture:ScientificFixture={...featureFixture,inputs:repeatedInputs,
  provenance:{...featureFixture.provenance,inputSha256:createHash("sha256").update(JSON.stringify(repeatedInputs)).digest("hex")}};
