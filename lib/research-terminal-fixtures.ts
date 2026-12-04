import {frames,type CandleEnvelope,type ContractContext,type LedgerEvent,type ObservationEnvelope,
  type SourceLineage,type SyntheticResearchAdapter,type FeatureEnvelope,type IntentEnvelope,type ExecutionEnvelope} from "./research-terminal";

const open=Date.parse("2026-12-03T09:00:00+05:30");
export const previewCutoff=open+186*60000;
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
    const base=300+index*30;
    const price=(minute:number)=>Math.round((base+Math.sin(minute/5)*1.8+minute*(index%2===0?0.041:-0.041))*10)/10;
    const minutes=Array.from({length:180},(_,minute)=>({
      open:price(minute),close:price(minute+1),
      high:Math.max(price(minute),price(minute+1))+0.4,low:Math.min(price(minute),price(minute+1))-0.4,
      volume:10+(minute*17+index*7)%37,
    }));
    // Frames derive from the same synthetic minute path, while final slots exercise the reviewed quality states.
    const candles=frames.flatMap(frame=>Array.from({length:minutes.length/frame},(_,slot):CandleEnvelope=>{
      const offset=slot*frame;
      const endMs=open+(offset+frame)*60000;
      const id=`bar-${index}-${frame}-${slot}`;
      const finalSlot=offset+frame===minutes.length;
      const state=!finalSlot?"COMPLETE":index===1&&frame===15?"MISSING":index===2&&frame===60?"UNRESOLVED":
        index===3&&frame===5?"INVALID":"COMPLETE";
      const shell={schema:"canonical-candle.mock.v1" as const,context,id,frame,startMs:open+offset*60000,endMs};
      if(state!=="COMPLETE")return {...shell,lineage:lineage([]),state,revision:state==="UNRESOLVED"?"CONFLICT":"NONE"};
      const clocks={eventMs:endMs,availableMs:endMs+1,receiptMs:endMs+2};
      const inputId="input-"+id;
      observations.push({schema:"de-observation.mock.v1",context,lineage:lineage([inputId]),id:inputId,clocks,status:"FIXTURE_ACCEPTED"});
      const group=minutes.slice(offset,offset+frame);
      return {...shell,lineage:lineage([inputId]),state,revision:"FIXED_FIXTURE",clocks,
        ohlcv:{open:group[0].open.toFixed(1),high:Math.max(...group.map(row=>row.high)).toFixed(1),
          low:Math.min(...group.map(row=>row.low)).toFixed(1),close:group.at(-1)!.close.toFixed(1),
          volume:String(group.reduce((sum,row)=>sum+row.volume,0))}};
    }));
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
    const receivedMs=previewCutoff-30000;
    const sample=(value: string, receiptMs=receivedMs)=>({
      value,clocks:{eventMs:receiptMs-2,availableMs:receiptMs-1,receiptMs},
    });
    return {observations,candles,ledger,market:{
      openInterest:index===2?null:sample(String(1400+index*130),index===1?receivedMs-12*60000:receivedMs),
      depth:index===0||index===2?sample(`${(price(180)-0.1).toFixed(1)} × 18 bid / ${(price(180)+0.1).toFixed(1)} × 21 ask`,
        index===2?receivedMs-12*60000:receivedMs):null,
    }};
  },
};
