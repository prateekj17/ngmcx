import type {FlightQuery} from "./flight-ledger";
import {numericPrice,scaledPrice} from "./flight-intraday-numeric";

export type IntradaySource="SYNTHETIC"|"UPSTOX_STAGING";
type Snapshot={
  available_ms:string; receipt_ms:string; trade_event_ms:string|null;
  provider_ms:string|null; capture:string; price_text:string|null;
};

export async function snapshotBinding(query:FlightQuery,source:IntradaySource,required:boolean){
  const [schema]=await query<{binding:string|null}>(
    "SELECT to_regclass('public.falcon_frr04_binding')::text AS binding");
  if(!schema?.binding){
    if(required)throw Error("FRR-04 database binding missing");
    return false;
  }
  const rows=await query<{source:IntradaySource;version:string}>(
    "SELECT source, version FROM public.falcon_frr04_binding");
  if(rows.length!==1||rows[0].source!==source||rows[0].version!=="frr04.1")
    throw Error("FRR-04 database binding mismatch");
  return true;
}

export async function readSnapshot(query:FlightQuery,enabled:boolean,source:IntradaySource,contract:string,cutoffMs:number){
  const snapshots=enabled?await query<Snapshot>(`SELECT available_ms::text, receipt_ms::text,
      trade_event_ms::text, provider_ms::text, capture, price_text FROM public.falcon_frr04_snapshot
      WHERE source=$1 AND contract=$2 AND available_ms <= $3 AND receipt_ms <= $3
      ORDER BY falcon_frr04_snapshot.receipt_ms DESC, capture LIMIT 2`,[source,contract,cutoffMs]):[];
  const row=snapshots[0];
  const receiptMs=row?Number(row.receipt_ms):null;
  const availabilityMs=row?Number(row.available_ms):null;
  const providerSnapshotMs=row?.provider_ms==null?null:Number(row.provider_ms);
  const tradeTime=row?.trade_event_ms==null?null:Number(row.trade_event_ms);
  let state="MISSING";
  if(receiptMs!==null&&availabilityMs!==null){
    if(!Number.isSafeInteger(receiptMs)||!Number.isSafeInteger(availabilityMs)||
      availabilityMs<=0||availabilityMs>receiptMs||receiptMs>cutoffMs||
      (providerSnapshotMs!==null&&(!Number.isSafeInteger(providerSnapshotMs)||providerSnapshotMs<=0||providerSnapshotMs>receiptMs))||
      !row.capture.trim())state="INVALID";
    else if(row.receipt_ms===snapshots[1]?.receipt_ms)state="UNAVAILABLE";
    else state=cutoffMs-receiptMs>90000?"STALE":"OBSERVED";
  }
  let priceState=state;
  if(state==="OBSERVED"){
    if(tradeTime===null||row.price_text===null)priceState="MISSING";
    else if(!Number.isSafeInteger(tradeTime)||tradeTime<=0||tradeTime>availabilityMs!||
      scaledPrice(row.price_text)===null)priceState="INVALID";
    else if(cutoffMs-tradeTime>90000)priceState="STALE";
  }
  const priceExact=priceState==="OBSERVED"?row.price_text:null;
  return {state,priceState,snapshotSource:row?source:null,snapshotCapture:row?.capture??null,
    snapshotReceiptMs:receiptMs,snapshotAvailabilityMs:availabilityMs,providerSnapshotMs:state==="INVALID"?null:providerSnapshotMs,
    receiptUtc:receiptMs===null?null:receiptMs/1000,availabilityUtc:availabilityMs===null?null:availabilityMs/1000,
    tradeExchangeMs:priceState==="OBSERVED"?tradeTime:null,priceExact,price:priceExact===null?null:numericPrice(priceExact)};
}
