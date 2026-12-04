import {fields,pageLimit,type DeEvent,type DePage} from "./de-synthetic-contract";

export function validatePage(page:DePage,contract:string,cutoff:number,epoch?:string,after=0){
  if(page.mode!=="SYNTHETIC"||page.schema_version!=="0.1.0"||page.action!==null||page.contract_id!==contract||
    page.cutoff_ms!==cutoff||!page.watermark?.epoch||!Number.isSafeInteger(page.watermark.batch)||
    page.watermark.batch<after||epoch&&page.watermark.epoch!==epoch||!Array.isArray(page.changes)||
    page.changes.length>pageLimit||typeof page.has_more!=="boolean"||!page.cursor)throw Error("INVALID_ADAPTER_EVIDENCE");
  const valid=(event:DeEvent)=>event.contract===contract&&event.store_epoch===page.watermark.epoch&&
    event.source==="SYNTH_FIXTURE"&&Boolean(event.capture_id)&&/^[a-f0-9]{64}$/.test(event.raw_sha256)&&
    [event.batch,event.event_ms,event.availability_ms,event.receipt_ms,event.committed_ms].every(Number.isSafeInteger)&&
    event.batch>0&&event.batch<=page.watermark.batch&&event.event_ms<=event.availability_ms&&
    event.availability_ms<=event.receipt_ms&&event.receipt_ms<=event.committed_ms&&event.committed_ms<=cutoff;
  if("kind" in page.snapshot&&(!valid(page.snapshot)||page.snapshot.kind!=="SNAPSHOT"))throw Error("INVALID_SNAPSHOT");
  if(fields.some(key=>!["AVAILABLE","STALE","UNAVAILABLE","INVALID","UNRESOLVED"].includes(page.snapshot.fields?.[key]?.state)))
    throw Error("INVALID_FIELD_STATE");
  let previous=after;
  for(const row of page.changes){
    if(!valid(row)||row.batch<=previous||!["SNAPSHOT","CANDLE_1M"].includes(row.kind))throw Error("INVALID_ADAPTER_CHANGE");
    previous=row.batch;
  }
  if(page.has_more&&previous===after)throw Error("EMPTY_INCREMENTAL_PAGE");
  return previous;
}

export function candleHistory(events:readonly DeEvent[]){
  const intervals=new Map<number,{row:DeEvent;signature:string;conflict:boolean}>();
  for(const row of events){
    if(row.kind!=="CANDLE_1M")continue;
    const signature=JSON.stringify(["open","high","low","close","volume"].map(key=>{
      const field=row.fields[key];
      return [field?.value,field?.state==="AVAILABLE"||field?.state==="STALE"?null:field?.state];
    }));
    const previous=intervals.get(row.event_ms);
    if(previous)previous.conflict ||= previous.signature!==signature;
    else intervals.set(row.event_ms,{row,signature,conflict:false});
  }
  let invalid=0;
  let unresolved=0;
  const bars:[string,number,number,number,number,number][]=[];
  for(const {row,conflict} of [...intervals.values()].sort((a,b)=>a.row.event_ms-b.row.event_ms)){
    const members=["open","high","low","close","volume"].map(key=>row.fields[key]);
    if(conflict||members.some(field=>field?.state==="UNRESOLVED")){unresolved++;continue;}
    if(members.some(field=>!field||!["AVAILABLE","STALE"].includes(field.state)||field.value===null||
      !/^-?\d+(?:\.\d+)?$/.test(field.value))){invalid++;continue;}
    const [open,high,low,close,volume]=members.map(field=>Number(field.value));
    if(![open,high,low,close,volume].every(Number.isFinite)||high<Math.max(open,close)||low>Math.min(open,close)||volume<0){invalid++;continue;}
    bars.push([new Date(row.event_ms).toISOString(),open,high,low,close,volume]);
  }
  return {bars,invalid,unresolved};
}
