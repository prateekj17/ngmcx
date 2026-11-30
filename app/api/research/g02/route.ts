import {runG02,type ResearchBar} from "@/lib/g02-research";
import {NextResponse} from "next/server";
import {getDb} from "@/lib/db";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(req:Request){
 const secret=process.env.REFRESH_SECRET;
 const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
 if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return reply({status:"UNAUTHORIZED"},401);
 try{
 const sql=getDb();
 const rows=await sql`SELECT symbol,expiry::text AS expiry,day::text AS day,record FROM falcon_mcx_history ORDER BY symbol,expiry,day`;
 const globalRows=await sql`SELECT observation_day::text AS day,to_jsonb(t) AS record FROM falcon_nymex_continuous_history t ORDER BY observation_day`;
 const fxRows=await sql`SELECT observation_day::text AS day,t.record AS record FROM falcon_global_storage_history t WHERE series='DEXINUS' ORDER BY observation_day`;
 const parse=(rs:Record<string,unknown>[],keys:string[])=>rs.map(r=>{const a=r.record as Record<string,unknown>;const k=keys.find(k=>a[k]!=null);return {day:String(r.day),value:k?Number(a[k]):NaN};}).filter(r=>Number.isFinite(r.value)&&r.value>0);
 const us=parse(globalRows,["close","price","settlement","value"]);
 const fx=parse(fxRows,["value","price","DEXINUS","rate","close"]);
 if(us.length!==globalRows.length||fx.length!==fxRows.length||!us.length||!fx.length||new Set(us.map(r=>r.day)).size!==us.length||new Set(fx.map(r=>r.day)).size!==fx.length)return reply({status:"GLOBAL_SCHEMA_OR_DATA_CHECK",usRows:globalRows.length,fxRows:fxRows.length,usValid:us.length,fxValid:fx.length,usFields:Object.keys(globalRows[0]?.record??{}),fxFields:Object.keys(fxRows[0]?.record??{})},422);
 return reply(runG02(rows as ResearchBar[], us, fx));
 }catch{return reply({status:"BACKTEST_FAILED"},503);}
}
