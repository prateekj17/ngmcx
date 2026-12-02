import {createHash} from "node:crypto";

export type FeedMode = "SYNTHETIC" | "UPSTOX_HISTORICAL";
type Product = "NATURALGAS" | "NATGASMINI";
export type FlightContract = {key:string; product:Product; expiry:string; slot:"FRONT"|"NEXT"};
export type FlightBar = {day:string; open:number; high:number; low:number; close:number; volume:number; oi:number|null; observedAt:string};

export function isDay(value:unknown):value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(+parsed) && parsed.toISOString().slice(0,10) === value;
}

export function verifyContractMap(input:unknown):FlightContract[] {
  if (!Array.isArray(input) || input.length !== 4) throw Error("Expected four reviewed futures instruments");
  const keys = new Set<string>();
  const slots = new Set<string>();
  for (const row of input) {
    if (!row || !/^MCX_FO\|\d+$/.test(row.key) || !isDay(row.expiry) ||
        !["NATURALGAS","NATGASMINI"].includes(row.product) || !["FRONT","NEXT"].includes(row.slot) ||
        keys.has(row.key) || slots.has(row.product + row.slot)) throw Error("Invalid contract mapping");
    keys.add(row.key);
    slots.add(row.product + row.slot);
  }
  for (const product of ["NATURALGAS","NATGASMINI"]) {
    const front = input.find(row=>row.product===product && row.slot==="FRONT");
    const next = input.find(row=>row.product===product && row.slot==="NEXT");
    if (front.expiry >= next.expiry) throw Error("Contract expiries out of order");
  }
  return input;
}

export async function readDailyCandles(options:{
  contract:FlightContract; from:string; through:string; todayIst:string;
  get?:typeof fetch; mode:FeedMode; analyticsToken?:string;
}) {
  const {contract,from,through,todayIst,get=fetch,mode,analyticsToken} = options;
  if (!isDay(from) || !isDay(through) || !isDay(todayIst) || from>through || through>=todayIst ||
      through>=contract.expiry || !/^MCX_FO\|\d+$/.test(contract.key)) throw Error("Invalid completed-session range");
  if (mode==="SYNTHETIC" && (!options.get || analyticsToken)) throw Error("Synthetic transport required");
  if (mode==="UPSTOX_HISTORICAL" && !analyticsToken?.trim()) throw Error("Analytics Token missing");
  const url = `https://api.upstox.com/v3/historical-candle/${encodeURIComponent(contract.key)}/days/1/${through}/${from}`;
  const response = await get(url,{method:"GET",redirect:"error",cache:"no-store",signal:AbortSignal.timeout(8000),
    headers:analyticsToken ? {Authorization:`Bearer ${analyticsToken}`,Accept:"application/json"} : {Accept:"application/json"}});
  if (!response.ok) throw Error(`Provider HTTP ${response.status}`);
  const payload = await response.json();
  const candles = payload?.data?.candles;
  if (payload?.status!=="success" || !Array.isArray(candles) || candles.length>366) throw Error("Invalid candle response");
  const seen = new Set<string>();
  return candles.map((row:unknown):FlightBar=>{
    if (!Array.isArray(row) || row.length!==7) throw Error("Invalid candle shape");
    const [timestamp,open,high,low,close,volume,oi] = row;
    const day = typeof timestamp==="string" ? timestamp.slice(0,10) : "";
    if (typeof timestamp!=="string" || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d\+05:30$/.test(timestamp) ||
      !Number.isFinite(Date.parse(timestamp)) || !isDay(day) || day<from || day>through || seen.has(day) ||
      ![open,high,low,close].every(price=>typeof price==="number" && Number.isFinite(price) && price>0) ||
      low>Math.min(open,close) || high<Math.max(open,close) ||
      !Number.isSafeInteger(volume) || volume<0 || (oi!==null && (!Number.isSafeInteger(oi) || oi<0))) throw Error("Invalid candle observation");
    seen.add(day);
    return {day,open,high,low,close,volume,oi,observedAt:new Date(timestamp).toISOString()};
  }).sort((a:FlightBar,b:FlightBar)=>a.day.localeCompare(b.day));
}

export type FlightObservation = FlightBar & FlightContract & {mode:FeedMode; mappingVersion:string; hash:string};

export async function collectFlightBatch(options:{
  mapping:unknown; mappingVersion:string; from:string; through:string; todayIst:string;
  expectedSessions:string[]; mode:FeedMode; get?:typeof fetch; analyticsToken?:string;
}) {
  const mapping = verifyContractMap(options.mapping);
  if (!/^[a-f0-9]{64}$/.test(options.mappingVersion) || !options.expectedSessions.length ||
    options.expectedSessions.some((day,index)=>!isDay(day) || day<options.from || day>options.through ||
      (index>0 && day<=options.expectedSessions[index-1]))) throw Error("Reviewed calendar and mapping version required");
  const batches = await Promise.all(mapping.map(async contract => {
    const bars = await readDailyCandles({...options,contract});
    if (bars.map((bar:FlightBar)=>bar.day).join()!==options.expectedSessions.join()) throw Error("Incomplete or unexpected session coverage");
    return bars.map((bar:FlightBar)=>{
      const record={...contract,...bar,mode:options.mode,mappingVersion:options.mappingVersion};
      return {...record,hash:createHash("sha256").update(JSON.stringify(record)).digest("hex")};
    });
  }));
  return batches.flat();
}
