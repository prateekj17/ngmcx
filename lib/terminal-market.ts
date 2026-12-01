export type MarketBar=[day:string,open:number,high:number,low:number,close:number,volume:number];
export type MarketContract={symbol:string;expiry:string;bars:MarketBar[]};
export type MarketArchive={contracts:MarketContract[];through:string;origin:"SNAPSHOT"|"DATABASE";ingestedAt:string|null};
export const validDate=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-\d\d-\d\d$/.test(x)
  &&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
export const validSymbol=(value:unknown)=>value==="NATURALGAS"||value==="NATGASMINI";
export const sourceHash=(value:unknown)=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
export function validBar(row:unknown):row is MarketBar{
  if(!Array.isArray(row)||row.length!==6||!validDate(row[0])||!row.slice(1).every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0))return false;
  const [,open,high,low,close,volume]=row;
  return low<=Math.min(open,close)&&Math.max(open,close)<=high&&Number.isSafeInteger(volume);
}

export function alignContracts(near:MarketContract,far:MarketContract){
  if(near.symbol!==far.symbol||near.expiry>=far.expiry)return [];
  const farByDay=new Map(far.bars.map(bar=>[bar[0],bar]));
  return near.bars.flatMap(bar=>{
    const other=farByDay.get(bar[0]);
    return other?[{day:bar[0],near:bar[4],far:other[4],spread:other[4]-bar[4],nearLots:bar[5],farLots:other[5]}]:[];
  });
}

export function curveOn(contracts:MarketContract[],symbol:string,session:string){
  return contracts.filter(c=>c.symbol===symbol&&c.expiry>session).flatMap(c=>{
    const bar=c.bars.find(bar=>bar[0]===session);
    return bar?[{expiry:c.expiry,close:bar[4],volume:bar[5]}]:[];
  }).sort((a,b)=>a.expiry.localeCompare(b.expiry));
}
