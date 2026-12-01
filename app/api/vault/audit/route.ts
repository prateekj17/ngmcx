import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic="force-dynamic";
const relations=[
  "falcon_mcx_history","falcon_eia_price_history","falcon_nymex_continuous_history",
  "falcon_global_storage_history","falcon_noaa_history","falcon_noaa_gaps",
  "falcon_eia_storage_observations","falcon_eia_storage_vintages","falcon_eia_storage_reports",
  "falcon_weather_snapshots","falcon_weather_vintages","falcon_global_observations",
  "falcon_fundamental_observations","falcon_cot_observations",
];
export async function GET(req:Request) {
  const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  const secret=process.env.REFRESH_SECRET;
  const supplied=Buffer.from(req.headers.get("authorization")??"");
  const expected=Buffer.from(`Bearer ${secret??""}`);
  if(!secret||supplied.length!==expected.length||!timingSafeEqual(supplied,expected)){
    return reply({status:"UNAUTHORIZED"},401);
  }
  try{
    const sql=getDb();
    const rows=await sql`SELECT c.relname AS relation,pg_total_relation_size(c.oid)::text AS total_bytes,
      pg_relation_size(c.oid)::text AS heap_bytes,pg_indexes_size(c.oid)::text AS index_bytes,
      greatest(c.reltuples, -1)::text AS estimated_rows
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind='r' AND c.relname=ANY(${relations}::text[])
      ORDER BY c.relname`;
    return reply({status:rows.length===relations.length?"OK":"PARTIAL",checkedAt:new Date().toISOString(),
      rows,missing:relations.filter(name=>!rows.some(row=>row.relation===name))});
  }catch {
    return reply({status:"UNAVAILABLE"},503);
  }
}
