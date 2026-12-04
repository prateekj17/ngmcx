import {frames,type CandleEnvelope,type ContractContext,type LedgerEvent,type ObservationEnvelope,
  type SourceLineage,type SyntheticResearchAdapter,type FeatureEnvelope,type IntentEnvelope,type ExecutionEnvelope} from "./research-terminal";

const open=Date.parse("2026-12-03T09:00:00+05:30");
export const previewCutoff=open+66*60000;
const catalog:ContractContext[]=(["NATURALGAS","NATGASMINI"] as const).flatMap((product,p)=>
  ["2026-12-28","2027-01-25"].map((expiry,e)=>({
    version:"synthetic-contract.v1",contractId:`fixture:${product}:${expiry}`,instrument:`fixture-MCX-${p*2+e+1}`,
    product,expiry,sessionId:"fixture-2026-12-03",source:"SYNTHETIC",sessionOpenMs:open,sessionCloseMs:open+8*3600000,
    tick:"0.10",lotMultiplier:product==="NATURALGAS"?1250:250,
  })));

export const terminalFixture:SyntheticResearchAdapter={
  version:"terminal.mock.v1",
  catalog,
  read(context){
    const index=catalog.findIndex(item=>item.contractId===context.contractId);
    if(index<0)return {observations:[],candles:[],ledger:[]};
    const observations:ObservationEnvelope[]=[];
    const lineage=(ids:readonly string[]):SourceLineage=>({
      adapterVersion:"terminal.mock.v1",calendarVersion:"fixture-session.v1",fixtureId:context.contractId,contributorIds:ids,
    });
    const candles=frames.map((frame):CandleEnvelope=>{
      const endMs=open+60*60000;
      const id=`bar-${index}-${frame}`;
      const state=index===1&&frame===15?"MISSING":index===2&&frame===60?"UNRESOLVED":
        index===3&&frame===5?"INVALID":"COMPLETE";
      const shell={schema:"canonical-candle.mock.v1" as const,context,id,frame,startMs:endMs-frame*60000,endMs};
      if(state!=="COMPLETE")return {...shell,lineage:lineage([]),state,revision:state==="UNRESOLVED"?"CONFLICT":"NONE"};
      const clocks={eventMs:endMs,availableMs:endMs+1,receiptMs:endMs+2};
      const inputId="input-"+id;
      observations.push({schema:"de-observation.mock.v1",context,lineage:lineage([inputId]),id:inputId,clocks,status:"FIXTURE_ACCEPTED"});
      const base=300+index*30;
      const close=base+(index%2===0?frame/10:-frame/10);
      return {...shell,lineage:lineage([inputId]),state,revision:"FIXED_FIXTURE",clocks,
        ohlcv:{open:base.toFixed(1),high:(Math.max(base,close)+1).toFixed(1),low:(Math.min(base,close)-1).toFixed(1),
          close:close.toFixed(1),volume:String(frame*10)}};
    });
    const rejectionId="quarantine-"+index;
    const rejectedAt=previewCutoff-60000;
    observations.push({schema:"de-observation.mock.v1",context,lineage:lineage([rejectionId]),id:rejectionId,
      clocks:{eventMs:rejectedAt,availableMs:rejectedAt,receiptMs:rejectedAt},status:"QUARANTINED",reason:"Fixture revision conflict"});
    const ledger:LedgerEvent[]=[];
    const first=observations[0];
    if(first){
      const cutoffMs=first.clocks.receiptMs;
      const common={context,lineage:lineage([first.id]),review:"QRI-005A_PENDING" as const,decisionId:"example-decision",
        parentId:"ORB",cutoffMs};
      const after=(n:number)=>({eventMs:cutoffMs+n,availableMs:cutoffMs+n,receiptMs:cutoffMs+n});
      const feature:FeatureEnvelope={...common,schema:"quant-feature.mock.v1",id:"example-feature",clocks:after(0),
        values:[{name:"fixture-close",decimal:String(300+index*30)}],inputDigest:"fixture-reference-only"};
      const intent:IntentEnvelope={...common,schema:"quant-intent.mock.v1",id:"example-intent",clocks:after(1),
        featureId:feature.id,outcome:"UNAVAILABLE",reason:"QRI-005A independent acceptance pending"};
      const execution:ExecutionEnvelope={...common,schema:"quant-execution.mock.v1",id:"example-execution",clocks:after(2),
        intentId:intent.id,outcome:"UNAVAILABLE",quoteIds:[]};
      for(const envelope of [feature,intent,execution]){
        ledger.push({schema:"research-ledger.mock.v1",context,lineage:envelope.lineage,id:"log-"+envelope.id,
          recordedMs:envelope.clocks.receiptMs,event:{type:"EVIDENCE",envelope}});
      }
      ledger.push({schema:"research-ledger.mock.v1",context,lineage:common.lineage,id:"log-correction",
        recordedMs:cutoffMs+3,event:{type:"CORRECTION",supersedes:"log-example-execution",reason:"Fixture execution evidence withdrawn"}});
    }
    return {observations,candles,ledger};
  },
};
