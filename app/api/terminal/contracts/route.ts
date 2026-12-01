import {NextResponse} from "next/server";
import {getDb} from "@/lib/db";
import {sourceHash,validBar,validDate,validSymbol,type MarketArchive,type MarketContract} from "@/lib/terminal-market";

export const dynamic="force-dynamic";
export const maxDuration=15;

export async function GET(){
  const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"no-store"}});
  if(process.env.MCX_DATA_AUTHORIZED!=="true"||process.env.MCX_TERMINAL_READ_ENABLED!=="true"){
    return reply({status:"NOT_ENABLED"},503);
  }
  try{
    const sql=getDb();
    const asOf=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
    const rows=await sql`
      WITH contracts AS (
        SELECT DISTINCT symbol, expiry FROM falcon_mcx_history
        WHERE symbol IN ('NATURALGAS','NATGASMINI')
          AND expiry >= ${asOf}::date - 30 AND expiry <= ${asOf}::date + 365
        ORDER BY expiry, symbol LIMIT 24
      )
      SELECT c.symbol,c.expiry::text,r.day::text,r.record,r.imported_at
      FROM contracts c CROSS JOIN LATERAL (
        SELECT day,record,imported_at FROM falcon_mcx_history h
        WHERE h.symbol=c.symbol AND h.expiry=c.expiry AND day<expiry AND day<=${asOf}::date
          AND record->>'execution_flag'='UNVERIFIED_EXECUTION'
        ORDER BY day DESC LIMIT 60
      ) r ORDER BY c.symbol,c.expiry,r.day`;
    const contracts=new Map<string,MarketContract>();
    const seen=new Set<string>();
    let through="",ingestedAt="";
    for(const row of rows){
      const {symbol,expiry,day,record}=row;
      const bar=[day,record?.Open,record?.High,record?.Low,record?.Close,record?.["Volume(Lots)"]];
      const ingested=new Date(row.imported_at);
      if(!validSymbol(symbol)||!validDate(expiry)||!validBar(bar)||day>=expiry||day>asOf
        ||!sourceHash(record?.sha256)||record?.Symbol!==symbol||record?.day!==day||record?.expiry!==expiry
        ||!Number.isFinite(ingested.valueOf())||ingested.valueOf()>Date.now())throw Error("Invalid archive observation");
      const id=`${symbol}|${expiry}`;
      const key=`${id}|${day}`;
      if(seen.has(key))throw Error("Duplicate archive observation");
      seen.add(key);
      const contract=contracts.get(id)??{symbol,expiry,bars:[]};
      contract.bars.push(bar);contracts.set(id,contract);
      if(day>through)through=day;
      if(ingested.toISOString()>ingestedAt)ingestedAt=ingested.toISOString();
    }
    if(!through||!["NATURALGAS","NATGASMINI"].every(product=>[...contracts.values()].some(c=>c.symbol===product))){
      return reply({status:"INCOMPLETE_ARCHIVE"},503);
    }
    const data:MarketArchive={contracts:[...contracts.values()],through,origin:"DATABASE",ingestedAt};
    return reply(data);
  }catch{return reply({status:"UNAVAILABLE"},503);}
}
