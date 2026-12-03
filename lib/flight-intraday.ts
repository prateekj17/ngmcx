import type {FlightQuery} from "./flight-ledger";

type Candle={start:number;received:number;open:number;high:number;low:number;close:number;volume:number};
type Mode="SYNTHETIC"|"UPSTOX_HISTORICAL";
type Stored={
  event_ms:string; available_ms:string; receipt_ms:string; session_ist:string;
  revision_order:string|null; capture:string; content_hash:string; payload:string;
};
type MinuteState="OBSERVED"|"MISSING"|"INVALID"|"ORDER_UNRESOLVED";
type JournalMinute=Candle & {
  state:"OBSERVED"; eventMs:number; availabilityMs:number; receiptMs:number; sessionIst:string;
  firstAvailabilityMs:number; firstReceiptMs:number; revisionOrder:string|null; capture:string; contentHash:string;
};
type Snapshot={received_utc:string; packet:string};
const MAX_SESSION_SECONDS=16*3600;
const istDate=(ms:number)=>new Date(ms+19800000).toISOString().slice(0,10);
const number=(value:unknown)=>typeof value==="number" || (typeof value==="string" && /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) ? Number(value):NaN;

function decodeMinute(row:Stored,start:number,cutoffMs:number):JournalMinute|null{
  const eventMs=number(row.event_ms), availabilityMs=number(row.available_ms), receiptMs=number(row.receipt_ms);
  if(eventMs!==start*1000||![availabilityMs,receiptMs].every(Number.isSafeInteger)||
    availabilityMs<eventMs+60000||receiptMs<availabilityMs||receiptMs>cutoffMs||
    row.session_ist!==istDate(eventMs)||!row.capture?.trim()||!row.content_hash?.trim()||
    (row.revision_order!==null&&!/^\d+$/.test(row.revision_order)))return null;

  let payload:unknown;
  try{payload=JSON.parse(row.payload);}catch{return null;}
  if(!Array.isArray(payload)||payload.length!==5||
    !payload.slice(0,4).every(price=>typeof price==="string")||typeof payload[4]!=="number")return null;
  const [open,high,low,close,volume]=payload.map(number);
  if(![open,high,low,close].every(price=>Number.isFinite(price)&&price>0)||
    low>Math.min(open,close)||high<Math.max(open,close)||
    !Number.isSafeInteger(volume)||volume<0)return null;
  return {state:"OBSERVED",start,received:receiptMs/1000,open,high,low,close,volume,
    eventMs,availabilityMs,receiptMs,sessionIst:row.session_ist,firstAvailabilityMs:availabilityMs,firstReceiptMs:receiptMs,
    revisionOrder:row.revision_order,capture:row.capture,contentHash:row.content_hash};
}

function resolveMinute(rows:Stored[],start:number,cutoffMs:number):
  {state:MinuteState; bar?:JournalMinute}{
  let first:JournalMinute|undefined;
  const payloadByOrder=new Map<string|null,string>();
  let winner:JournalMinute|undefined;
  let ambiguous=false;
  let unordered=false;
  for(const row of rows){
    const bar=decodeMinute(row,start,cutoffMs);
    if(!bar)return {state:"INVALID"};
    first??=bar;
    const order=bar.revisionOrder;
    // Compare both stored digest and payload so malformed duplicate digests cannot mask a conflict.
    const fingerprint=JSON.stringify([row.content_hash,row.payload]);
    const known=payloadByOrder.get(order);
    if(known!==undefined&&known!==fingerprint)ambiguous=true;
    payloadByOrder.set(order,fingerprint);
    if(order===null)unordered=true;
    if(!winner||(order!==null&&winner.revisionOrder!==null&&BigInt(order)>BigInt(winner.revisionOrder)))winner=bar;
  }
  if(!first||!winner)return {state:"MISSING"};
  if(ambiguous||(unordered&&new Set(payloadByOrder.values()).size>1))return {state:"ORDER_UNRESOLVED"};
  // SQL orders identical captures by first receipt. Without proven ordering the producer uses the first row.
  return {state:"OBSERVED",bar:{...(unordered?first:winner),
    firstAvailabilityMs:first.availabilityMs,firstReceiptMs:first.receiptMs}};
}

export async function readIntraday(query:FlightQuery,config:{mode:Mode;contracts:string[];start:number;end:number;cutoff:number}){
  const {mode,contracts,start,end,cutoff}=config;
  if ((mode!=="SYNTHETIC"&&mode!=="UPSTOX_HISTORICAL")||![start,end,cutoff].every(n=>Number.isSafeInteger(n)&&n>0)||start%300||end%60||end<=start||
    end-start>MAX_SESSION_SECONDS||cutoff<start||cutoff>Number.MAX_SAFE_INTEGER/1000||
    istDate(start*1000)!==istDate(end*1000-1)||!Array.isArray(contracts)||contracts.length!==4||contracts.some(key=>typeof key!=="string")||new Set(contracts).size!==4||
    !["NATURALGAS","NATGASMINI"].every(product=>contracts.filter(key=>key.split(":")[1]===product).length===2)||
    new Set(contracts.map(key=>key.split(":")[3])).size!==4||
    contracts.some(key=>!/^UPSTOX:(NATURALGAS|NATGASMINI):\d{13}:MCX_FO\|\d+$/.test(key)||Number(key.split(":")[2])<end*1000))
    throw Error("Invalid reviewed intraday manifest");
  const completed=Math.min(end,Math.floor(cutoff/60)*60);
  const cutoffMs=cutoff*1000;
  const source=mode==="SYNTHETIC"?"SYNTHETIC":"UPSTOX_STAGING";
  return Promise.all(contracts.map(async contract=>{
    const [rows,snapshots]=await Promise.all([
      query<Stored>(`SELECT event_ms::text, available_ms::text, receipt_ms::text, session_ist,
        revision_order::text, capture, content_hash, payload FROM falcon_frr02_minute
        WHERE source=$1 AND contract=$2 AND event_ms >= $3 AND event_ms < $4
          AND available_ms <= $5 AND receipt_ms <= $5
        ORDER BY falcon_frr02_minute.receipt_ms, capture`,[source,contract,start*1000,completed*1000,cutoffMs]),
      query<Snapshot>(`SELECT received_utc::text,packet FROM falcon_frr_snapshot
        WHERE contract=$1 AND received_utc <= $2 ORDER BY falcon_frr_snapshot.received_utc DESC, content_hash LIMIT 2`,[contract,cutoff]),
    ]);
    const byStart=new Map<number,Stored[]>();
    for(const row of rows){
      const eventMs=number(row.event_ms);
      if(!Number.isSafeInteger(eventMs)||eventMs%60000||eventMs<start*1000||eventMs>=completed*1000)
        throw Error("Invalid persisted journal event");
      const time=eventMs/1000;
      const revisions=byStart.get(time)??[];
      revisions.push(row);
      byStart.set(time,revisions);
    }
    const bars1m:JournalMinute[]=[];
    const bars5m:(Candle & {eventMs:number; availabilityMs:number; receiptMs:number})[]=[];
    const gaps:number[]=[];
    const minuteStates:{start:number;state:MinuteState}[]=[];
    const fiveMinuteStates:typeof minuteStates=[];
    const minuteByStart=new Map<number,ReturnType<typeof resolveMinute>>();
    for(let time=start;time<completed;time+=60){
      const minute=resolveMinute(byStart.get(time)??[],time,cutoffMs);
      minuteByStart.set(time,minute);
      minuteStates.push({start:time,state:minute.state});
      if(minute.bar)bars1m.push(minute.bar);
      else gaps.push(time);
    }
    for(let time=start;time+300<=completed;time+=300){
      const window=[0,60,120,180,240].map(offset=>minuteByStart.get(time+offset)!);
      const state=window.some(row=>row.state==="INVALID")?"INVALID":
        window.some(row=>row.state==="ORDER_UNRESOLVED")?"ORDER_UNRESOLVED":
        window.some(row=>row.state==="MISSING")?"MISSING":"OBSERVED";
      const bars=window.flatMap(row=>row.bar?[row.bar]:[]);
      const volume=bars.reduce((total,bar)=>total+bar.volume,0);
      fiveMinuteStates.push({start:time,state:Number.isSafeInteger(volume)?state:"INVALID"});
      if(state!=="OBSERVED"||!Number.isSafeInteger(volume))continue;
      const receiptMs=Math.max(...bars.map(bar=>bar.receiptMs));
      bars5m.push({start:time,eventMs:time*1000,received:receiptMs/1000,receiptMs,
        availabilityMs:Math.max(...bars.map(bar=>bar.availabilityMs)),open:bars[0].open,
        high:Math.max(...bars.map(bar=>bar.high)),low:Math.min(...bars.map(bar=>bar.low)),
        close:bars[4].close,volume});
    }
    const states=[...minuteStates,...fiveMinuteStates];
    const recovery=states.some(row=>row.state==="INVALID")?"INVALID":
      minuteStates.some(row=>row.state==="ORDER_UNRESOLVED")?"ORDER_UNRESOLVED":
      gaps.length?"GAPS_OPEN":"COMPLETE_THROUGH_CUTOFF";
    const received=snapshots.length?number(snapshots[0].received_utc):null;
    let state=received===null?"MISSING":!Number.isSafeInteger(received)||received>cutoff||
      snapshots[0].received_utc===snapshots[1]?.received_utc?"UNAVAILABLE":cutoff-received>90?"STALE":"OBSERVED";
    let packet;
    if(state==="OBSERVED"){
      try{
        packet=JSON.parse(snapshots[0].packet);
        if(!packet||typeof packet!=="object"||Array.isArray(packet))state="INVALID";
      }catch{state="INVALID";}
    }
    const tradeTime=number(packet?.exchangeTradeMs);
    const price=number(packet?.price);
    const priceState=state!=="OBSERVED"?state:!Number.isSafeInteger(tradeTime)||tradeTime<=0||tradeTime>cutoff*1000||
      !Number.isFinite(price)||price<=0?"MISSING":cutoff*1000-tradeTime>90000?"STALE":"OBSERVED";
    return {contract,mode,source,journalVersion:"frr02.1",state,priceState,receiptUtc:received,availabilityUtc:received,
      tradeExchangeMs:priceState==="OBSERVED"?tradeTime:null,price:priceState==="OBSERVED"?price:null,
      oi:"UNAVAILABLE_SOURCE_CLOCK",depth:"UNAVAILABLE_SOURCE_CLOCK",
      recovery,gaps,minuteStates,fiveMinuteStates,bars1m,bars5m};
  }));
}
