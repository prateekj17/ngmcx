import {getDb} from "@/lib/db";
import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export async function GET(){
 try{
 const sql=getDb();
 const checks=[
 ["MCX historical",()=>sql`SELECT symbol AS series,count(*)::int AS records,min(day)::text AS earliest,max(day)::text AS latest FROM falcon_mcx_history GROUP BY symbol`],
 ["EIA price history",()=>sql`SELECT series,count(*)::int AS records,min(observation_day)::text AS earliest,max(observation_day)::text AS latest FROM falcon_eia_price_history GROUP BY series`],
 ["NYMEX continuous",()=>sql`SELECT count(*)::int AS records,min(observation_day)::text AS earliest,max(observation_day)::text AS latest FROM falcon_nymex_continuous_history`],
 ["Global and storage history",()=>sql`SELECT series,count(*)::int AS records,min(observation_day)::text AS earliest,max(observation_day)::text AS latest FROM falcon_global_storage_history GROUP BY series`],
 ["NOAA history",()=>sql`SELECT kind AS series,count(*)::int AS records,min(COALESCE(record->>'target_day',left(record->>'target_utc',10))) AS earliest,max(COALESCE(record->>'target_day',left(record->>'target_utc',10))) AS latest,count(*) FILTER (WHERE record->>'available_at' IS NOT NULL)::int AS publication_times FROM falcon_noaa_history GROUP BY kind ORDER BY kind`],
 ["NOAA documented gaps",()=>sql`SELECT run_day::text AS series,count(*)::int AS records FROM falcon_noaa_gaps GROUP BY run_day ORDER BY run_day`],
 ["EIA storage captures",()=>sql`SELECT count(*)::int AS records,max(retrieved_at) AS last_capture  ,min(period)::text AS earliest,max(period)::text AS latest,count(DISTINCT period)::int AS unique_periods FROM falcon_eia_storage_observations`],
 ["NOAA weather captures",()=>sql`SELECT count(*)::int AS records,max(retrieved_at) AS last_capture  ,min(forecast_day)::text AS earliest,max(forecast_day)::text AS latest FROM falcon_weather_snapshots`],
 ["Global captures",()=>sql`SELECT series,count(*)::int AS records,max(retrieved_at) AS last_capture,max(observation_day)::text AS latest FROM falcon_global_observations GROUP BY series`],
 ["Fundamental captures",()=>sql`SELECT metric AS series,count(*)::int AS records,count(DISTINCT period)::int AS unique_periods,max(period)::text AS latest,max(retrieved_at) AS last_capture FROM falcon_fundamental_observations GROUP BY metric`],
 ["CFTC captures",()=>sql`SELECT count(*)::int AS records,count(DISTINCT report_day)::int AS unique_periods,max(report_day)::text AS latest,max(retrieved_at) AS last_capture,count(published_at)::int AS publication_times FROM falcon_cot_observations`]
 ] as const;
 const sources=await Promise.all(checks.map(async ([name,query])=>{try{return {name,status:"OK",rows:await query()};}catch{return {name,status:"UNAVAILABLE",rows:[]};}}));
 return NextResponse.json({status:sources.every(s=>s.status==="OK")?"OK":"PARTIAL",checked_at:new Date().toISOString(),sources,research_only:true},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({status:"UNAVAILABLE"},{status:503});}
}
