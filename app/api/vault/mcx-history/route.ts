import {NextResponse} from "next/server";
import {getDb} from "../../../../lib/db";
export const dynamic="force-dynamic";
export const maxDuration=60;
function allowed(req:Request){return !!process.env.REFRESH_SECRET&&req.headers.get("authorization")==="Bearer "+process.env.REFRESH_SECRET;}
async function schema(){const sql=getDb();await sql`CREATE TABLE IF NOT EXISTS falcon_mcx_history(symbol text NOT NULL, expiry date NOT NULL, day date NOT NULL, record jsonb NOT NULL, imported_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(symbol,expiry,day))`;return sql;}
function date(v:unknown):v is string {return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;}
export async function POST(req:Request){
 if(!allowed(req))return NextResponse.json({status:"UNAUTHORIZED"},{status:401});
 if(process.env.MCX_DATA_AUTHORIZED!=="true")return NextResponse.json({status:"AWAITING_DATA_PERMISSION"},{status:409});
 try{
 const {rows}=await req.json();
 if(!Array.isArray(rows)||!rows.length||rows.length>500)return NextResponse.json({status:"INVALID_BATCH"},{status:400});
 const keys=new Set<string>();
 for(const r of rows){
 if(!r||!["NATURALGAS","NATGASMINI"].includes(r.Symbol)||r["Instrument Name"]!=="FUTCOM"||!date(r.day)||!date(r.expiry)||r.day>r.expiry||r.day>new Date().toISOString().slice(0,10)||typeof r.sha256!=="string"||!/^[a-f0-9]{64}$/.test(r.sha256))throw Error("invalid row");
 for(const k of ["Close","Volume(Lots)","Open Interest(Lots)"]){if(typeof r[k]!=="number"||!Number.isFinite(r[k])||r[k]<0)throw Error("invalid number");}
 if(!Number.isInteger(r["Volume(Lots)"])||!Number.isInteger(r["Open Interest(Lots)"]))throw Error("invalid lots");
 for(const k of ["Open","High","Low","Previous Close"]){if(r[k]!==null&&(typeof r[k]!=="number"||!Number.isFinite(r[k])||r[k]<0))throw Error("invalid price");}
 const key=[r.Symbol,r.expiry,r.day].join("|");if(keys.has(key))throw Error("duplicate key");keys.add(key);
 r.execution_flag=r["Volume(Lots)"]===0?"NO_VOLUME":r.Open===null||r.High===null||r.Low===null||r.Low>r.High||r.Open<r.Low||r.Open>r.High?"INVALID_OHLC":r.Close<r.Low||r.Close>r.High?(r.day===r.expiry?"EXPIRY_SETTLEMENT_EXCEPTION":"CLOSE_OUTSIDE_RANGE"):"UNVERIFIED_EXECUTION";
 }
 const sql=await schema();
 const payload=JSON.stringify(rows);
 const inserted=await sql`INSERT INTO falcon_mcx_history(symbol,expiry,day,record) SELECT r->>'Symbol',(r->>'expiry')::date,(r->>'day')::date,r FROM jsonb_array_elements(${payload}::jsonb) r ON CONFLICT DO NOTHING RETURNING symbol`;
 const check=await sql`SELECT count(*)::int AS matched FROM jsonb_array_elements(${payload}::jsonb) r JOIN falcon_mcx_history h ON h.symbol=r->>'Symbol' AND h.expiry=(r->>'expiry')::date AND h.day=(r->>'day')::date AND h.record=r`;
 const matched=Number(check[0].matched);
 return NextResponse.json({status:matched===rows.length?"OK":"CONFLICT",received:rows.length,inserted:inserted.length,matched},{status:matched===rows.length?200:409});
 }catch{return NextResponse.json({status:"INGEST_FAILED"},{status:422});}
}
export async function GET(req:Request){
 if(!allowed(req))return NextResponse.json({status:"UNAUTHORIZED"},{status:401});
 try{const sql=await schema();const rows=await sql`SELECT symbol,count(*)::int AS records,count(DISTINCT expiry)::int AS contracts,min(day) AS earliest,max(day) AS latest FROM falcon_mcx_history GROUP BY symbol ORDER BY symbol`;const flags=await sql`SELECT record->>'execution_flag' AS flag,count(*)::int AS records FROM falcon_mcx_history GROUP BY 1`;return NextResponse.json({status:"OK",rows,flags});}catch{return NextResponse.json({status:"VAULT_UNAVAILABLE"},{status:503});}
}
