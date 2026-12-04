// Reserved interface for independently accepted genuine integration.
export type AuthoritativeMcxContractSpecification={
  schema:"falcon-mcx-contract-specification.v1";
  authority:"MCX";
  specificationVersion:string;
  manifestSha256:string;
  acceptanceEvidenceSha256:string;
  effectiveFromMs:number;
  effectiveThroughMs:number;
  calendarVersion:string;
  calendarSha256:string;
  sourceEntitlementRef:string;
  sourceSchemaVersion:string;
  contractId:string;
  providerInstrument:string;
  product:"NATURALGAS"|"NATGASMINI";
  expiry:string;
  listingDate:string;
  lastTradableDate:string;
  tick:string;
  lotUnits:number;
};
