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
type Contract={product:"NATURALGAS"|"NATGASMINI";expiry:string;instrument:string;id:string;tick:string;lotUnits:number};
type FixtureProvenance={source:"SYNTHETIC";session:string;calendarVersion:string;reviewedOpenMs:number;reviewedCloseMs:number;inputSha256:string;engineVersion:"0.1.0-review"};
export type ScientificFixture={schema:"falcon-science.fixture.v1";contract:Contract;provenance:FixtureProvenance;
  cutoffMs:number;inputs:({id:string;contractId:string;source:"SYNTHETIC"}&Clock)[];features:{parent:typeof parents[number]["id"];id:string;decimal:string;operatorVersion:string;inputIds:string[]}[]};

const validMs=(value:number)=>Number.isSafeInteger(value)&&value>0&&value<=8640000000000000-19800000;
const isoDay=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const positiveDecimal=(value:string)=>/^\d{1,18}(\.\d{1,18})?$/.test(value)&&/[1-9]/.test(value);
const opaqueDecimal=(value:string)=>/^-?\d{1,36}(\.\d{1,36})?$/.test(value);

export function syntheticScientificView(fixture:ScientificFixture,requestedContract:Contract,asOf:number){
  const unavailable={state:"UNAVAILABLE" as const,features:[] as ScientificFixture["features"],qualification:"BLOCKED" as const};
  const {contract,provenance:p,cutoffMs}=fixture;
  if(fixture.schema!=="falcon-science.fixture.v1"||p.source!=="SYNTHETIC"||
    p.engineVersion!=="0.1.0-review"||!/^\d{4}-\d{2}-\d{2}$/.test(p.session)||
    !p.calendarVersion.trim()||!/^[0-9a-f]{64}$/.test(p.inputSha256)||
    !isoDay(contract.expiry)||!isoDay(p.session)||p.session>contract.expiry||
    !["NATURALGAS","NATGASMINI"].includes(contract.product)||!/^MCX_FO\|\d+$/.test(contract.instrument)||
    contract.id!==`MCX:${contract.product}:${contract.expiry}:${contract.instrument}`||
    !positiveDecimal(contract.tick)||!Number.isSafeInteger(contract.lotUnits)||contract.lotUnits<=0||
    ![asOf,cutoffMs,p.reviewedOpenMs,p.reviewedCloseMs].every(validMs)||
    p.reviewedOpenMs%60000!==0||p.reviewedCloseMs%60000!==0||
    new Date(p.reviewedOpenMs+19800000).toISOString().slice(0,10)!==p.session||
    new Date(p.reviewedCloseMs-1+19800000).toISOString().slice(0,10)!==p.session||
    p.reviewedOpenMs>=p.reviewedCloseMs||p.reviewedCloseMs-p.reviewedOpenMs>86400000||
    cutoffMs<p.reviewedOpenMs||cutoffMs>p.reviewedCloseMs||cutoffMs>asOf||
    !(["product","expiry","instrument","id","tick","lotUnits"] as const).every(key=>contract[key]===requestedContract[key]))return unavailable;

  const evidence=new Map<string,Clock>();
  const duplicates=new Set<string>();
  const visible=fixture.inputs.filter(row=>!(row.availableMs>cutoffMs||row.receiptMs>cutoffMs||row.eventMs>cutoffMs));
  if(createHash("sha256").update(JSON.stringify(visible)).digest("hex")!==p.inputSha256)return unavailable;
  for(const row of visible){
    // Isolate future records before validating their remaining fields or considering conflicts.
    if(row.contractId!==contract.id||row.source!=="SYNTHETIC")return unavailable;
    if(!row.id||![row.eventMs,row.availableMs,row.receiptMs].every(validMs)||
      row.eventMs>row.availableMs||row.availableMs>row.receiptMs)continue;
    if(evidence.has(row.id))duplicates.add(row.id);
    evidence.set(row.id,row);
  }
  const featureKeys=new Map<string,number>();
  for(const row of fixture.features){
    const key=row.parent+":"+row.id;
    featureKeys.set(key,(featureKeys.get(key)??0)+1);
  }
  const features=fixture.features.filter(row=>parents.some(parent=>parent.id===row.parent)&&
    row.id.trim()&&row.operatorVersion.trim()&&opaqueDecimal(row.decimal)&&
    featureKeys.get(row.parent+":"+row.id)===1&&row.inputIds.length>0&&
    new Set(row.inputIds).size===row.inputIds.length&&
    row.inputIds.every(id=>evidence.has(id)&&!duplicates.has(id)));
  return features.length?{state:"SYNTHETIC_ONLY" as const,features,qualification:"BLOCKED" as const}:unavailable;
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
  const verified=observation&&observation.id&&[observation.eventMs,observation.availableMs,observation.receiptMs].every(validMs)&&
    observation.eventMs<=observation.availableMs&&observation.availableMs<=observation.receiptMs&&observation.receiptMs<=asOf
    ?observation:null;
  return {source:"SYNTHETIC" as const,collectorVersion:input.collectorVersion,observation:verified,
    connection:input.connection,recovery:input.recovery,missing:input.missing,unresolved:input.unresolved,
    sourceClockRejections:input.sourceClockRejections,
    freshness:verified?(asOf-verified.eventMs>input.freshnessLimitMs?"STALE":"FRESH"):"UNAVAILABLE"};
}

// Deliberately disconnected from the manual paper journal and event preview.
export type PendingQuantAssessment={schema:"falcon-quant-assessment.v1";action:"HOLD"|"REDUCE"|"PROTECT"|"EXIT";
  contract:Contract;positionId:string;cutoffMs:number;featureDigest:string;policyVersion:string;
  evidence:({id:string}&Clock)[]};
export function quantAssessmentGate(_candidate?:PendingQuantAssessment){
  return {status:"DISABLED" as const,action:null,reason:"Independent Quant and Product action-policy acceptance required"};
}
