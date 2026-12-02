import type {FlightQuery} from "./flight-ledger";

type Candle={start:number;received:number;open:number;high:number;low:number;close:number;volume:number};
type Mode="SYNTHETIC"|"UPSTOX_HISTORICAL";
type Stored={start_utc:string;observed:string;o:string;h:string;l:string;c:string;volume:string};
type Snapshot={received_utc:string; packet:string};
const MAX_SESSION_SECONDS=86400;
const number=(value:unknown)=>typeof value==="number" || (typeof value==="string" && /^\d+(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(value)) ? Number(value):NaN;

export async function readIntraday(query:FlightQuery,config:{mode:Mode;contracts:string[];start:number;end:number;cutoff:number}){
  const {mode,contracts,start,end,cutoff}=config;
  if (![start,end,cutoff].every(n=>Number.isSafeInteger(n)&&n>0)||start%300||end%60||end<=start||
    end-start>MAX_SESSION_SECONDS||cutoff<start||contracts.length!==4||new Set(contracts).size!==4||
    !["NATURALGAS","NATGASMINI"].every(product=>contracts.filter(key=>key.split(":")[1]===product).length===2)||
    new Set(contracts.map(key=>key.split(":")[3])).size!==4||
    contracts.some(key=>!/^UPSTOX:(NATURALGAS|NATGASMINI):\d{13}:MCX_FO\|\d+$/.test(key)||Number(key.split(":")[2])<end*1000))
    throw Error("Invalid reviewed intraday manifest");
  const completed=Math.min(end,Math.floor(cutoff/60)*60);
  return Promise.all(contracts.map(async contract=>{
    const [rows,snapshots]=await Promise.all([
      query<Stored>(`SELECT DISTINCT ON (start_utc)
        start_utc::text,observed::text,o,h,l,c,volume::text FROM falcon_stage_candle
        WHERE contract=$1 AND start_utc >= $2 AND start_utc < $3 AND observed <= $4
        ORDER BY start_utc, revision DESC`,[contract,start,completed,cutoff]),
      query<Snapshot>(`SELECT received_utc::text,packet FROM falcon_frr_snapshot
        WHERE contract=$1 AND received_utc <= $2 ORDER BY received_utc DESC, content_hash LIMIT 2`,[contract,cutoff]),
    ]);
    const bars=rows.map(row=>{
      const result={start:number(row.start_utc),received:number(row.observed),
        open:number(row.o),high:number(row.h),low:number(row.l),close:number(row.c),volume:number(row.volume)};
      if (!Number.isSafeInteger(result.start)||result.start%60||result.start<start||result.start>=completed||
        !Number.isSafeInteger(result.received)||result.received<result.start+60||result.received>cutoff||
        ![result.open,result.high,result.low,result.close].every(price=>Number.isFinite(price)&&price>0)||
        result.low>Math.min(result.open,result.close)||result.high<Math.max(result.open,result.close)||
        !Number.isSafeInteger(result.volume)||result.volume<0) throw Error("Invalid persisted intraday candle");
      return result;
    }).sort((a,b)=>a.start-b.start);
    const byStart=new Map(bars.map(row=>[row.start,row]));
    const bars5m:Candle[]=[];
    const gaps:number[]=[];
    for(let time=start;time<completed;time+=60){
      if(!byStart.has(time))gaps.push(time);
      if((time-start)%300||time+300>completed)continue;
      const window=[0,60,120,180,240].map(offset=>byStart.get(time+offset));
      if(!window.every((row):row is Candle=>row!==undefined))continue;
      bars5m.push({start:time,received:Math.max(...window.map(row=>row.received)),open:window[0].open,
        high:Math.max(...window.map(row=>row.high)),low:Math.min(...window.map(row=>row.low)),
        close:window[4].close,volume:window.reduce((total,row)=>total+row.volume,0)});
    }
    const received=snapshots.length?number(snapshots[0].received_utc):null;
    const state=received===null?"MISSING":!Number.isSafeInteger(received)||received>cutoff||
      snapshots[0].received_utc===snapshots[1]?.received_utc?"UNAVAILABLE":cutoff-received>90?"STALE":"OBSERVED";
    const packet=state==="OBSERVED"?JSON.parse(snapshots[0].packet):null;
    const tradeTime=number(packet?.exchangeTradeMs);
    const price=number(packet?.price);
    const priceState=state!=="OBSERVED"?state:!Number.isSafeInteger(tradeTime)||tradeTime>cutoff*1000||
      !Number.isFinite(price)||price<=0?"MISSING":cutoff*1000-tradeTime>90000?"STALE":"OBSERVED";
    return {contract,mode,state,priceState,receiptUtc:received,availabilityUtc:received,
      tradeExchangeMs:priceState==="OBSERVED"?tradeTime:null,price:priceState==="OBSERVED"?price:null,
      oi:"UNAVAILABLE_SOURCE_CLOCK",depth:"UNAVAILABLE_SOURCE_CLOCK",
      recovery:gaps.length?"GAPS_OPEN":"COMPLETE_THROUGH_CUTOFF",gaps,bars1m:bars,bars5m};
  }));
}
