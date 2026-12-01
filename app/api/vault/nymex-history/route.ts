import { getDb } from "@/lib/db";
import { NextResponse } from "next/server";
export const dynamic = "force-dynamic";
const series = ["RNGC1","RNGC2","RNGC3","RNGC4","RNGWHHD"];
function authorized(req: Request) { return !!process.env.REFRESH_SECRET && req.headers.get("authorization") === "Bearer " + process.env.REFRESH_SECRET; }
async function db() {
 const sql = getDb();
 await sql`CREATE TABLE IF NOT EXISTS falcon_eia_price_history(series text NOT NULL, observation_day date NOT NULL, price numeric NOT NULL CHECK(price > 0), source_sha256 text NOT NULL, imported_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(series,observation_day,source_sha256))`;
 return sql;
}
export async function GET(req: Request) {
 if (!authorized(req)) return NextResponse.json({ok:false},{status:401});
 try { const sql=await db(); const rows=await sql`SELECT series,count(*)::int AS records,count(DISTINCT observation_day)::int AS days,min(observation_day) AS earliest,max(observation_day) AS latest FROM falcon_eia_price_history GROUP BY series ORDER BY series`; return NextResponse.json({ok:true,rows}); } catch {return NextResponse.json({ok:false,error:"Database operation failed"},{status:500});}
}
export async function POST(req: Request) {
 if (!authorized(req)) return NextResponse.json({ok:false},{status:401});
 try {
 const body=await req.json();
 if(typeof body.source_sha256!=="string" || !/^[a-f0-9]{64}$/.test(body.source_sha256) || !Array.isArray(body.rows) || body.rows.length<1 || body.rows.length>1000) return NextResponse.json({ok:false,error:"Invalid batch"},{status:400});
 const keys=new Set<string>();
 for(const r of body.rows) {
 if(!r || !series.includes(r.series) || typeof r.day!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(r.day) || !Number.isFinite(Date.parse(r.day)) || new Date(r.day).toISOString().slice(0,10)!==r.day || typeof r.price!=="number" || !Number.isFinite(r.price) || r.price<=0 || (r.series!=="RNGWHHD" && r.day>"2024-04-05")) return NextResponse.json({ok:false,error:"Invalid observation"},{status:400});
 const key=r.series+":"+r.day; if(keys.has(key)) return NextResponse.json({ok:false,error:"Duplicate batch key"},{status:400}); keys.add(key);
 }
 const sql=await db();
 const inserted=await sql`INSERT INTO falcon_eia_price_history(series,observation_day,price,source_sha256) SELECT x.series,x.day::date,x.price,${body.source_sha256} FROM jsonb_to_recordset(${JSON.stringify(body.rows)}::jsonb) AS x(series text,day text,price numeric) ON CONFLICT(series,observation_day,source_sha256) DO NOTHING RETURNING series`;
 return NextResponse.json({ok:true,received:body.rows.length,inserted:inserted.length});
 } catch {return NextResponse.json({ok:false,error:"Import failed"},{status:500});}
}
