import {NO_TRADE} from "./research-decision";

export type Product="NATURALGAS"|"NATGASMINI";
export type Frame=1|5|10|15|60;
export type IntervalState="COMPLETE"|"MISSING"|"INVALID"|"UNRESOLVED";
export type Clocks={eventMs:number;availableMs:number;receiptMs:number};
export type ContractContext={
  version:"synthetic-contract.v1";contractId:string;instrument:string;product:Product;expiry:string;
  sessionId:string;sessionOpenMs:number;sessionCloseMs:number;source:"SYNTHETIC";tick:string;lotMultiplier:number;
};
export type SourceLineage={adapterVersion:string;calendarVersion:string;fixtureId:string;contributorIds:readonly string[]};
type Scope={context:ContractContext;lineage:SourceLineage};
export type ObservationEnvelope=Scope&{schema:"de-observation.mock.v1";id:string;clocks:Clocks;
  status:"FIXTURE_ACCEPTED"|"QUARANTINED";reason?:string};
export type CandleEnvelope=Scope&{schema:"canonical-candle.mock.v1";id:string;frame:Frame;startMs:number;endMs:number;
  state:IntervalState;revision:"FIXED_FIXTURE"|"CONFLICT"|"NONE";clocks?:Clocks;
  ohlcv?:{open:string;high:string;low:string;close:string;volume:string}};
type QuantScope=Scope&{review:"QRI-005A_PENDING";id:string;decisionId:string;parentId:string;cutoffMs:number;clocks:Clocks};
export type FeatureEnvelope=QuantScope&{schema:"quant-feature.mock.v1";values:readonly {name:string;decimal:string}[];inputDigest:string};
export type IntentEnvelope=QuantScope&{schema:"quant-intent.mock.v1";featureId:string;outcome:"UNAVAILABLE";reason:string};
export type ExecutionEnvelope=QuantScope&{schema:"quant-execution.mock.v1";intentId:string;outcome:"UNAVAILABLE"|"NO_FILL"|"UNRESOLVED";quoteIds:readonly string[]};
export type ResearchEnvelope=FeatureEnvelope|IntentEnvelope|ExecutionEnvelope;
export type LedgerEvent=Scope&{schema:"research-ledger.mock.v1";id:string;recordedMs:number;
  event:{type:"EVIDENCE";envelope:ResearchEnvelope}|{type:"CORRECTION";supersedes:string;reason:string}};
type FixtureMetric={value:string;clocks:Clocks};
export interface SyntheticResearchAdapter {
  version:"terminal.mock.v1";
  catalog:readonly ContractContext[];
  read(context:ContractContext,cutoffMs:number):{
    observations:readonly ObservationEnvelope[];
    candles:readonly CandleEnvelope[];
    ledger:readonly LedgerEvent[];
    market?:{openInterest:FixtureMetric|null;depth:FixtureMetric|null};
  };
}
export const frames=[1,5,10,15,60] as const;
export const scenarios=["WAIT","ENTER LONG","ENTER SHORT","HOLD","BOOK PARTIAL","PROTECT","REDUCE","EXIT FULL","RE-ENTER","NO TRADE"] as const;
export type Scenario=typeof scenarios[number];
export type GuardianEvidence={market:IntervalState|"STALE"|"QUARANTINED";qualification:"UNACCEPTED";expiry:"UNAVAILABLE"|"RESTRICTED";
  events:"UNAVAILABLE"|"CAUTION";position:"UNAVAILABLE"|"RESTRICTED";portfolio:"UNAVAILABLE"|"RESTRICTED";
  maxLoss:"UNAVAILABLE"|"BREACHED";intents:"UNAVAILABLE"|"CONFLICT"};
export type PendingGuardianPolicy={version:string;acceptanceRef:null;eventWindowMs?:number;positionLimit?:string;
  portfolioLimit?:string;maximumLoss?:string};
export function guardian(evidence:GuardianEvidence,_pendingPolicy?:PendingGuardianPolicy){
  const reasons=[
    ...(evidence.market==="COMPLETE"?[]:[{gate:"Market evidence",state:evidence.market}]),
    {gate:"Scientific qualification",state:evidence.qualification},
    {gate:"Expiry restrictions",state:evidence.expiry},{gate:"Event caution",state:evidence.events},
    {gate:"Position exposure",state:evidence.position},{gate:"Portfolio exposure",state:evidence.portfolio},
    {gate:"Maximum loss",state:evidence.maxLoss},{gate:"Strategy intentions",state:evidence.intents},
  ];
  return {decision:NO_TRADE,action:null,qualified:false,reasons} as const;
}

export function sameContext(a:ContractContext,b:ContractContext){
  return a.version===b.version&&a.contractId===b.contractId&&a.instrument===b.instrument&&a.product===b.product&&
    a.expiry===b.expiry&&a.sessionId===b.sessionId&&a.sessionOpenMs===b.sessionOpenMs&&a.sessionCloseMs===b.sessionCloseMs&&
    a.source===b.source&&a.tick===b.tick&&a.lotMultiplier===b.lotMultiplier;
}
export function resolveContext(catalog:readonly ContractContext[],product:Product,expiry:string|null){
  const matches=catalog.filter(c=>c.product===product&&c.expiry===expiry);
  return matches.length===1?matches[0]:null;
}

function visible(clocks:Clocks,cutoffMs:number){
  return [clocks.eventMs,clocks.availableMs,clocks.receiptMs,cutoffMs].every(n=>Number.isSafeInteger(n)&&n>0)&&
    clocks.eventMs<=clocks.availableMs&&clocks.availableMs<=clocks.receiptMs&&clocks.receiptMs<=cutoffMs;
}
function unambiguous<T extends {id:string}>(rows:readonly T[]){
  const groups=new Map<string,{row:T;encoded:string;conflict:boolean}>();
  for(const row of rows){
    const encoded=JSON.stringify(row);
    const group=groups.get(row.id);
    if(group)group.conflict ||= group.encoded!==encoded;
    else groups.set(row.id,{row,encoded,conflict:false});
  }
  return [...groups.values()].filter(item=>!item.conflict).map(item=>item.row).sort((a,b)=>a.id.localeCompare(b.id));
}

export function assembleTerminal(adapter:SyntheticResearchAdapter,context:ContractContext,cutoffMs:number){
  const selected=resolveContext(adapter.catalog,context.product,context.expiry);
  if(!selected||!sameContext(selected,context)||!Number.isSafeInteger(cutoffMs)||
    cutoffMs<context.sessionOpenMs||cutoffMs>context.sessionCloseMs)return null;
  const {observations,candles,ledger,market}=adapter.read(context,cutoffMs);
  const inScope=<T extends Scope>(row:T)=>sameContext(row.context,context);
  const available=unambiguous(observations.filter(row=>inScope(row)&&visible(row.clocks,cutoffMs)));
  const accepted=available.filter(row=>row.status==="FIXTURE_ACCEPTED");
  const fixtureLatestReceipt=accepted.reduce<number|null>((latest,row)=>Math.max(latest??0,row.clocks.receiptMs),null);
  const acceptedById=new Map(accepted.map(row=>[row.id,row]));
  const evidenceAt=(id:string,cutoff:number)=>(acceptedById.get(id)?.clocks.receiptMs??Infinity)<=cutoff;
  const candlesVisible=unambiguous(candles.filter(row=>{
    if(!inScope(row)||row.startMs<context.sessionOpenMs||row.endMs>cutoffMs||
      !frames.includes(row.frame)||row.startMs+row.frame*60000!==row.endMs||
      (row.startMs-context.sessionOpenMs)%(row.frame*60000)!==0)return false;
    if(row.state!=="COMPLETE")return true;
    return row.revision==="FIXED_FIXTURE"&&Boolean(row.clocks&&visible(row.clocks,cutoffMs)&&row.clocks.eventMs===row.endMs&&
      row.ohlcv&&row.lineage.contributorIds.length&&row.lineage.contributorIds.every(id=>evidenceAt(id,row.clocks!.receiptMs)));
  }));
  const ordered=unambiguous(ledger.filter(row=>inScope(row)&&Number.isSafeInteger(row.recordedMs)&&row.recordedMs>0&&row.recordedMs<=cutoffMs))
    .sort((a,b)=>a.recordedMs-b.recordedMs||a.id.localeCompare(b.id));
  const events:LedgerEvent[]=[];
  const active=new Set<string>();
  const evidenceById=new Map<string,{envelope:ResearchEnvelope;eventId:string}>();
  for(const row of ordered){
    if(row.event.type==="CORRECTION"){
      if(!row.event.reason.trim()||!active.delete(row.event.supersedes))continue;
    }else{
      const envelope=row.event.envelope;
      if(!inScope(envelope)||envelope.review!=="QRI-005A_PENDING"||evidenceById.has(envelope.id)||
        !visible(envelope.clocks,row.recordedMs)||!Number.isSafeInteger(envelope.cutoffMs)||
        envelope.cutoffMs<context.sessionOpenMs||envelope.cutoffMs>envelope.clocks.availableMs||
        !envelope.lineage.contributorIds.length||!envelope.lineage.contributorIds.every(id=>
          evidenceAt(id,envelope.schema==="quant-feature.mock.v1"?envelope.cutoffMs:envelope.clocks.receiptMs)))continue;
      if(envelope.schema!=="quant-feature.mock.v1"){
        const previous=evidenceById.get(envelope.schema==="quant-intent.mock.v1"?envelope.featureId:envelope.intentId);
        const earlier=previous?.envelope;
        if(!previous||!active.has(previous.eventId)||!earlier||earlier.decisionId!==envelope.decisionId||earlier.parentId!==envelope.parentId||
          earlier.cutoffMs!==envelope.cutoffMs||
          earlier.schema!==(envelope.schema==="quant-intent.mock.v1"?"quant-feature.mock.v1":"quant-intent.mock.v1"))continue;
      }
      evidenceById.set(envelope.id,{envelope,eventId:row.id});
      active.add(row.id);
    }
    events.push(row);
  }
  const quarantined=available.filter(row=>row.status==="QUARANTINED");
  const metric=(sample:FixtureMetric|null|undefined)=>{
    if(!sample||!visible(sample.clocks,cutoffMs))return {state:"UNAVAILABLE",value:null,receiptMs:null} as const;
    // Presentation age against fixture cutoff only. Genuine feed thresholds require acceptance.
    const state=cutoffMs-sample.clocks.receiptMs>10*60000?"STALE":"SYNTHETIC";
    return {state,value:state==="STALE"?null:sample.value,receiptMs:sample.clocks.receiptMs} as const;
  };
  return {context,cutoffMs,candles:candlesVisible,events,quarantined,
    market:{openInterest:metric(market?.openInterest),depth:metric(market?.depth)},
    fixtureLatestReceipt,qualifiedFreshness:"UNAVAILABLE" as const};
}

export function internalPreviews(view:NonNullable<ReturnType<typeof assembleTerminal>>,scenario:Scenario){
  return [
    ...view.events.map(row=>({id:"ledger:"+row.id,message:"Synthetic research event · "+row.event.type})),
    ...view.quarantined.map(row=>({id:"quality:"+row.id,message:"Synthetic data-quality interruption · "+(row.reason??"Quarantined")})),
    {id:"scenario:"+view.context.contractId+":"+scenario,message:"Synthetic position-state preview · "+scenario},
  ] as const;
}

export function frameHistory(candles:readonly CandleEnvelope[],frame:Frame){
  return candles.filter(row=>row.frame===frame).sort((a,b)=>a.startMs-b.startMs);
}
