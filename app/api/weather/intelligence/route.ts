import {NextResponse} from "next/server";
import {capturedForecastFreshness} from "@/lib/forecast-freshness";
import {getDb} from "@/lib/db";
export const dynamic="force-dynamic";
type Day={day:string;hdd:number;cdd:number;lowF:number;highF:number};
type City={city:string;region:string;issuedAt:string;days:Day[]};
export async function GET(){
 try{
 const sql=getDb();
 const rows=await sql`SELECT city,issued_at,captured_at,payload FROM (SELECT *,row_number() OVER(PARTITION BY city ORDER BY issued_at DESC) AS rn FROM falcon_weather_vintages) t WHERE rn<=2 ORDER BY city,issued_at DESC`;
 const cities=[...new Set(rows.map(r=>String(r.city)))];
 const now=Date.now();
 const results=cities.map(city=>{
 const versions=rows.filter(r=>r.city===city);
 const a=versions[0].payload as City;const b=versions[1]?.payload as City|undefined;
 const days=a.days.map(d=>{const p=b?.days.find(x=>x.day===d.day);return {...d,previousHdd:p?.hdd??null,previousCdd:p?.cdd??null,hddDelta:p?d.hdd-p.hdd:null,cddDelta:p?d.cdd-p.cdd:null};});
 return {city,region:a.region,issuedAt:a.issuedAt,freshness:capturedForecastFreshness(a.issuedAt,new Date(versions[0].captured_at).toISOString(),now),capturedAt:versions[0].captured_at,previousIssuedAt:b?.issuedAt??null,days};
 });
 return NextResponse.json({status:results.length?"OK":"EMPTY",results,research_only:true,decision:"NO_TRADE"},{headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({status:"UNAVAILABLE",results:[]},{status:503});}
}
