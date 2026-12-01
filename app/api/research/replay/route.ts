import {NextResponse} from "next/server";
import {getDb} from "@/lib/db";
import {timingSafeEqual} from "node:crypto";
export const dynamic="force-dynamic";
function date(v:string){return /^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
function reply(body:object,status=200){return NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});}
export async function GET(req:Request){
 const secret=process.env.REFRESH_SECRET;
 const actual=Buffer.from(req.headers.get("authorization")||"");
 const expected=Buffer.from("Bearer "+(secret||""));
 if(!secret||actual.length!==expected.length||!timingSafeEqual(actual,expected))return reply({status:"UNAUTHORIZED"},401);
 const p=new URL(req.url).searchParams;
 const symbol=p.get("symbol")||"NATURALGAS",expiry=p.get("expiry")||"",asOf=p.get("as_of")||"";
 if(!["NATURALGAS","NATGASMINI"].includes(symbol)||!date(expiry)||!date(asOf)||asOf>expiry||asOf>new Date().toISOString().slice(0,10))return reply({status:"INVALID_PARAMETERS"},400);
 try{
 const sql=getDb();
 const rows=await sql`SELECT day::text AS day,expiry::text AS expiry,symbol,record->'Open' AS open,record->'High' AS high,record->'Low' AS low,record->'Close' AS close,record->'Volume(Lots)' AS volume,record->'Open Interest(Lots)' AS oi,record->>'execution_flag' AS execution_flag FROM falcon_mcx_history WHERE symbol=${symbol} AND expiry=${expiry}::date AND day<=${asOf}::date ORDER BY day DESC LIMIT 250`;
 return reply({status:rows.length?"OK":"NO_RECORDS",symbol,expiry,as_of:asOf,cutoff:"Historical end-of-session date; original publication times unverified",research_only:true,decision:"NO_TRADE",rows:rows.reverse()});
 }catch{return reply({status:"VAULT_UNAVAILABLE"},503);}
}
