import type {HistoricalCandle} from "./market-data";
export type ReplayRow={day:string;expiry:string;symbol:string;open:unknown;high:unknown;low:unknown;close:unknown;volume:unknown;oi:unknown;execution_flag:unknown};
function date(s:string){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;}
function positive(v:unknown):v is number{return typeof v==="number"&&Number.isFinite(v)&&v>0;}
function lots(v:unknown):v is number{return typeof v==="number"&&Number.isSafeInteger(v)&&v>=0;}
export function qualifyReplay(rows:ReplayRow[],symbol:string,expiry:string,cutoff:string){
 if(!["NATURALGAS","NATGASMINI"].includes(symbol)||!date(expiry)||!date(cutoff)||cutoff>expiry)throw Error("Invalid replay identity");
 const candles:(HistoricalCandle & {oi:number})[]=[];
 const rejected:{day:string;reason:string}[]=[];
 let previous="";
 for(const r of rows){
  if(r.symbol!==symbol||r.expiry!==expiry||!date(r.day)||r.day>cutoff||r.day<=previous)throw Error("Mixed contract, future observation or unordered/duplicate session");
  previous=r.day;
  let reason="";
  if(r.day>=expiry)reason="EXPIRY_SESSION";
  else if(r.execution_flag!=="UNVERIFIED_EXECUTION")reason="SOURCE_FLAG:"+String(r.execution_flag);
  else if(!lots(r.volume)||r.volume===0||!lots(r.oi))reason="INVALID_LIQUIDITY";
  else if(!positive(r.open)||!positive(r.high)||!positive(r.low)||!positive(r.close)||r.low>Math.min(r.open,r.close)||r.high<Math.max(r.open,r.close))reason="INVALID_OHLC";
  if(reason){rejected.push({day:r.day,reason});continue;}
  candles.push({time:r.day,open:r.open as number,high:r.high as number,low:r.low as number,close:r.close as number,volume:r.volume as number,oi:r.oi as number});
 }
 // Do not silently bridge rejected sessions with a next-open strategy.
 return {symbol,expiry,cutoff,candles,rejected,eligibleForPrototype:candles.length>=60&&rejected.length===0,researchOnly:true,warning:"Original publication times, exchange calendar completeness and execution prices are unverified. Eligibility is input screening only, not strategy qualification."};
}
