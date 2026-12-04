import {createHash} from "node:crypto";

export const parents=[
  {id:"ORB",name:"Opening range breakout",features:"Six completed 5m bars, reviewed open and tick",dependency:"Review opening boundary and prior crossing rule"},
  {id:"MOMENTUM",name:"Momentum",features:"Prior six returns, ATR20 and midpoint",dependency:"Approve ATR seed and return conversion"},
  {id:"PULLBACK",name:"Trend pullback",features:"EMA12/26, eligible trade VWAP and next-bar confirmation",dependency:"Approve EMA conventions and qualify trade tape"},
  {id:"COMPRESSION",name:"Compression breakout",features:"Nonoverlapping 6/20 true-range windows and frozen edge",dependency:"Validate raw-to-exit invalidation on released closes"},
  {id:"MEAN_REVERSION",name:"VWAP mean reversion",features:"Trade VWAP and point-in-time deviation band",dependency:"Approve SD and re-entry conventions"},
  {id:"REJECTION",name:"Level rejection",features:"Prior completed session or prior 20-bar edge and range quartile",dependency:"Validate prior-session completeness and level precedence"},
  {id:"OI_VOLUME",name:"OI and volume confirmation",features:"Same-clock volume P75, released ΔOI and parent binding",dependency:"Qualify OI clocks and approve percentile convention"},
  {id:"EIA",name:"EIA scheduled reaction",features:"First release, prior consensus and aligned 5m/15m response",dependency:"Qualify vintages, release ID and session alignment"},
] as const;

type Clock={eventMs:number;availableMs:number;receiptMs:number};
type FixtureContract={schema:"falcon-mcx-contract.fixture.v1";product:"NATURALGAS"|"NATGASMINI";expiry:string;instrument:string;id:string;tick:string;lotUnits:number};
type FixtureProvenance={source:"SYNTHETIC";session:string;calendarVersion:string;reviewedOpenMs:number;reviewedCloseMs:number;inputSha256:string;engineVersion:"0.1.0-review"};
type FixtureObservation={id:string;contractId:string;source:"SYNTHETIC";revisionKey?:string;revisionOrder?:number}&Clock;
type Feature={parent:typeof parents[number]["id"];id:string;decimal:string;operatorVersion:string;inputIds:string[]};
export type ScientificFixture={schema:"falcon-science.fixture.v1";contract:FixtureContract;provenance:FixtureProvenance;
  cutoffMs:number;inputs:FixtureObservation[];features:Feature[]};

const validMs=(value:unknown):value is number=>typeof value==="number"&&Number.isSafeInteger(value)&&value>0&&value<=8640000000000000-19800000;
const isoDay=(value:unknown):value is string=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const nonempty=(value:unknown):value is string=>typeof value==="string"&&value.trim().length>0;
const record=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==="object"&&!Array.isArray(value);
const positiveDecimal=(value:unknown)=>typeof value==="string"&&/^\d{1,18}(\.\d{1,18})?$/.test(value)&&/[1-9]/.test(value);
const opaqueDecimal=(value:unknown)=>typeof value==="string"&&/^-?\d{1,36}(\.\d{1,36})?$/.test(value);

type Reason="INVALID_ENVELOPE"|"CONTRACT_MISMATCH"|"DIGEST_MISMATCH"|"MALFORMED_OBSERVATION"|
  "IDENTITY_MISMATCH"|"INVALID_CLOCK"|"DUPLICATE_IDENTITY"|"CONFLICTING_REVISION"|"MALFORMED_FEATURE"|
  "DUPLICATE_FEATURE"|"EVIDENCE_UNAVAILABLE";
type AuditEntry={scope:"envelope"|"observation"|"feature";id:string|null;reason:Reason;visibleIndex?:number};

export function syntheticScientificView(input:unknown,requestedContract:unknown,asOf:number){
  const quarantine:AuditEntry[]=[];
  const unavailable=(reason?:Reason)=>{
    if(reason)quarantine.push({scope:"envelope",id:null,reason});
    return {state:"UNAVAILABLE" as const,features:[] as Feature[],qualification:"BLOCKED" as const,quarantine};
  };
  if(!record(input)||input.schema!=="falcon-science.fixture.v1"||!record(input.contract)||!record(input.provenance)||
    !Array.isArray(input.inputs)||!Array.isArray(input.features)||!record(requestedContract))return unavailable("INVALID_ENVELOPE");
  const {contract,provenance:p,cutoffMs}=input;
  if(contract.schema!=="falcon-mcx-contract.fixture.v1"||!isoDay(contract.expiry)||
    (contract.product!=="NATURALGAS"&&contract.product!=="NATGASMINI")||
    !nonempty(contract.instrument)||!/^MCX_FO\|\d+$/.test(contract.instrument)||
    contract.id!==`MCX:${contract.product}:${contract.expiry}:${contract.instrument}`||
    !positiveDecimal(contract.tick)||typeof contract.lotUnits!=="number"||!Number.isSafeInteger(contract.lotUnits)||contract.lotUnits<=0||
    !(["schema","product","expiry","instrument","id","tick","lotUnits"] as const).every(key=>contract[key]===requestedContract[key]))
    return unavailable("CONTRACT_MISMATCH");
  if(p.source!=="SYNTHETIC"||p.engineVersion!=="0.1.0-review"||!isoDay(p.session)||p.session>contract.expiry||
    !nonempty(p.calendarVersion)||typeof p.inputSha256!=="string"||!/^[0-9a-f]{64}$/.test(p.inputSha256)||
    !validMs(asOf)||!validMs(cutoffMs)||!validMs(p.reviewedOpenMs)||!validMs(p.reviewedCloseMs)||
    p.reviewedOpenMs%60000!==0||p.reviewedCloseMs%60000!==0||
    new Date(p.reviewedOpenMs+19800000).toISOString().slice(0,10)!==p.session||
    new Date(p.reviewedCloseMs-1+19800000).toISOString().slice(0,10)!==p.session||
    p.reviewedOpenMs>=p.reviewedCloseMs||p.reviewedCloseMs-p.reviewedOpenMs>86400000||
    cutoffMs<p.reviewedOpenMs||cutoffMs>p.reviewedCloseMs||cutoffMs>asOf)return unavailable("INVALID_ENVELOPE");

  // Filter by individually valid future clocks before inspecting payload, identity, or revision fields.
  const visible:unknown[]=input.inputs.filter(row=>!record(row)||
    ![row.eventMs,row.availableMs,row.receiptMs].some(clock=>validMs(clock)&&clock>cutoffMs));
  const identityCounts=new Map<string,number>();
  const revisionCounts=new Map<string,number>();
  for(const row of visible){
    if(!record(row))continue;
    if(nonempty(row.id))identityCounts.set(row.id,(identityCounts.get(row.id)??0)+1);
    if(nonempty(row.revisionKey))revisionCounts.set(row.revisionKey,(revisionCounts.get(row.revisionKey)??0)+1);
  }
  const eligible=new Set<string>();
  visible.forEach((row,visibleIndex)=>{
    if(!record(row)){
      quarantine.push({scope:"observation",id:null,visibleIndex,reason:"MALFORMED_OBSERVATION"});
      return;
    }
    const id=nonempty(row.id)?row.id:null;
    const reasons:Reason[]=[];
    if(!id||(row.revisionKey!==undefined||row.revisionOrder!==undefined)&&
      (!nonempty(row.revisionKey)||typeof row.revisionOrder!=="number"||!Number.isSafeInteger(row.revisionOrder)||row.revisionOrder<0))
      reasons.push("MALFORMED_OBSERVATION");
    if(row.contractId!==contract.id||row.source!=="SYNTHETIC")reasons.push("IDENTITY_MISMATCH");
    if(!validMs(row.eventMs)||!validMs(row.availableMs)||!validMs(row.receiptMs)||
      row.eventMs>row.availableMs||row.availableMs>row.receiptMs)reasons.push("INVALID_CLOCK");
    if(id&&(identityCounts.get(id)??0)>1)reasons.push("DUPLICATE_IDENTITY");
    // The fixture interface does not resolve revisions. Competing candidates are withheld as a set.
    if(nonempty(row.revisionKey)&&(revisionCounts.get(row.revisionKey)??0)>1)reasons.push("CONFLICTING_REVISION");
    for(const reason of reasons)quarantine.push({scope:"observation",id,visibleIndex,reason});
    if(id&&!reasons.length)eligible.add(id);
  });
  if(createHash("sha256").update(JSON.stringify(visible)).digest("hex")!==p.inputSha256)
    return unavailable("DIGEST_MISMATCH");

  const keys=new Map<string,number>();
  for(const row of input.features){
    if(record(row)&&nonempty(row.parent)&&nonempty(row.id)){
      const key=JSON.stringify([row.parent,row.id]);
      keys.set(key,(keys.get(key)??0)+1);
    }
  }
  const features:Feature[]=[];
  for(const row of input.features){
    const id=record(row)&&nonempty(row.id)?row.id:null;
    const parent=record(row)?parents.find(entry=>entry.id===row.parent):undefined;
    if(!record(row)||!id||!parent||!nonempty(row.operatorVersion)||!opaqueDecimal(row.decimal)||
      !Array.isArray(row.inputIds)||!row.inputIds.length||!row.inputIds.every(nonempty)||
      new Set(row.inputIds).size!==row.inputIds.length){
      quarantine.push({scope:"feature",id,reason:"MALFORMED_FEATURE"});
    }else if((keys.get(JSON.stringify([row.parent,id]))??0)>1){
      quarantine.push({scope:"feature",id,reason:"DUPLICATE_FEATURE"});
    }else if(!row.inputIds.every(key=>eligible.has(key))){
      quarantine.push({scope:"feature",id,reason:"EVIDENCE_UNAVAILABLE"});
    }else{
      features.push({parent:parent.id,id,decimal:row.decimal as string,operatorVersion:row.operatorVersion,inputIds:row.inputIds});
    }
  }
  return features.length?{state:"SYNTHETIC_ONLY" as const,features,qualification:"BLOCKED" as const,quarantine}:unavailable();
}

export type OperationalFixture={schema:"falcon-operations.fixture.v1";source:"SYNTHETIC";collectorVersion:string;
  observation:({id:string}&Clock)|null;connection:"CONNECTED"|"DISCONNECTED";recovery:"IDLE"|"RECOVERING";
  missing:number;unresolved:number;sourceClockRejections:number;freshnessLimitMs:number};

export function syntheticOperationsView(input:OperationalFixture,asOf:number){
  if(input.schema!=="falcon-operations.fixture.v1"||input.source!=="SYNTHETIC"||!validMs(asOf)||
    !input.collectorVersion.trim()||!["CONNECTED","DISCONNECTED"].includes(input.connection)||
    !["IDLE","RECOVERING"].includes(input.recovery)||
    ![input.missing,input.unresolved,input.sourceClockRejections].every(n=>Number.isSafeInteger(n)&&n>=0)||
    !Number.isSafeInteger(input.freshnessLimitMs)||input.freshnessLimitMs<=0)return null;
  const observation=input.observation;
  const future=observation&&[observation.eventMs,observation.availableMs,observation.receiptMs]
    .some(clock=>validMs(clock)&&clock>asOf);
  const verified=observation&&!future&&nonempty(observation.id)&&
    [observation.eventMs,observation.availableMs,observation.receiptMs].every(validMs)&&
    observation.eventMs<=observation.availableMs&&observation.availableMs<=observation.receiptMs
    ?observation:null;
  const quarantine:AuditEntry[]=observation&&!future&&!verified?[{scope:"observation",
    id:nonempty(observation.id)?observation.id:null,reason:nonempty(observation.id)?"INVALID_CLOCK":"MALFORMED_OBSERVATION"}]:[];
  return {source:"SYNTHETIC" as const,collectorVersion:input.collectorVersion,observation:verified,quarantine,
    connection:input.connection,recovery:input.recovery,missing:input.missing,unresolved:input.unresolved,
    sourceClockRejections:input.sourceClockRejections,
    freshness:verified?(asOf-verified.eventMs>input.freshnessLimitMs?"STALE":"FRESH"):"UNAVAILABLE"};
}

// Deliberately disconnected from the manual paper journal and event preview.
export type PendingQuantAssessment={schema:"falcon-quant-assessment.v1";action:"HOLD"|"REDUCE"|"PROTECT"|"EXIT";
  contract:import("./scientific-contract-specification").AuthoritativeMcxContractSpecification;positionId:string;cutoffMs:number;featureDigest:string;policyVersion:string;
  evidence:({id:string}&Clock)[]};
export function quantAssessmentGate(_candidate?:PendingQuantAssessment){
  return {status:"DISABLED" as const,action:null,reason:"Independent Quant and Product action-policy acceptance required"};
}
