import {NextResponse} from "next/server";
import {forecastFreshness} from "@/lib/forecast-freshness";
import {getDb} from "@/lib/db";
import {GET as weather} from "../route";
export const dynamic="force-dynamic";
export const maxDuration=60;
type Day={day:string;hdd:number;cdd:number;lowF:number;highF:number};
type City={city:string;region:string;status:string;issuedAt:string|null;days:Day[]};
export async function GET(req:Request){
 const secret=process.env.REFRESH_SECRET;
 if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return NextResponse.json({status:"UNAUTHORIZED"},{status:401});
 try{
 const sql=getDb();
 await sql`CREATE TABLE IF NOT EXISTS falcon_weather_vintages(city TEXT NOT NULL,issued_at TIMESTAMPTZ NOT NULL,captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),payload JSONB NOT NULL,PRIMARY KEY(city,issued_at))`;
 const response=await weather();const data=await response.json();
 const results=[];
 const now=Date.now();
 for(const c of (data.regions??[]) as City[]){
 const freshness=forecastFreshness(c.issuedAt,now);
 if(c.status!=="OK"||!c.issuedAt||freshness.status==="INVALID"){results.push({city:c.city,status:"UNAVAILABLE"});continue;}
 const inserted=await sql`INSERT INTO falcon_weather_vintages(city,issued_at,payload) VALUES(${c.city},${c.issuedAt}::timestamptz,${JSON.stringify(c)}::jsonb) ON CONFLICT DO NOTHING RETURNING city`;
 if(freshness.status==="STALE"){results.push({city:c.city,status:"STALE_ARCHIVE_ONLY",newVintage:inserted.length>0,issuedAt:c.issuedAt});continue;}
 const rows=await sql`SELECT issued_at,payload FROM falcon_weather_vintages WHERE city=${c.city} ORDER BY issued_at DESC LIMIT 2`;
 const latest=rows[0]?.payload as City|undefined;const prior=rows[1]?.payload as City|undefined;
 const matched=(latest?.days??[]).flatMap(d=>{const p=prior?.days.find(x=>x.day===d.day);return p?[{day:d.day,hddDelta:d.hdd-p.hdd,cddDelta:d.cdd-p.cdd}]:[];});
 results.push({city:c.city,region:c.region,status:matched.length?"COMPARABLE":"AWAITING_COMPARABLE_VINTAGE",newVintage:inserted.length>0,issuedAt:latest?.issuedAt,previousIssuedAt:prior?.issuedAt??null,matchedDays:matched.length,days:matched,hddDelta:matched.length?matched.reduce((a,d)=>a+d.hddDelta,0):null,cddDelta:matched.length?matched.reduce((a,d)=>a+d.cddDelta,0):null});
 }
 const available=results.filter(city=>city.status!=="UNAVAILABLE"&&city.status!=="STALE_ARCHIVE_ONLY").length;
 const status=available===0?(results.some(city=>city.status==="STALE_ARCHIVE_ONLY")?"ARCHIVE_ONLY":"SOURCE_UNAVAILABLE"):available<results.length?"PARTIAL":"OK";
 return NextResponse.json({status,research_only:true,decision:"NO_TRADE",source:"NWS hourly city forecasts",retrievedAt:new Date().toISOString(),results,limitations:["City samples, not national demand-weighted forecasts","NWS update time is not GFS or ECMWF release time","Capture occurs only when endpoint is called; upstream cache may delay discovery","Matched local forecast dates only; no climatological baseline"]},{status:status==="SOURCE_UNAVAILABLE"||status==="ARCHIVE_ONLY"?502:200,headers:{"Cache-Control":"no-store"}});
 }catch{return NextResponse.json({status:"CAPTURE_FAILED"},{status:500});}
}
