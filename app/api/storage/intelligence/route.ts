import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=30;
const SERIES="NW2_EPG0_SWO_R48_BCF";
const DAY=86400000;
const date=(s:string)=>Date.parse(s+"T00:00:00Z");
export async function GET(){
 const key=process.env.EIA_API_KEY;
 const base=key?"https://api.eia.gov/v2/natural-gas/stor/wkly/data/":process.env.EIA_STORAGE_API_URL;
 if(!base)return NextResponse.json({status:"NOT_CONFIGURED",researchOnly:true,decision:"NO_TRADE"},{status:503});
 let stage="URL_CONFIGURATION";
 try{
  const url=new URL(base);
  if(url.protocol!=="https:"||url.hostname!=="api.eia.gov")throw new Error("Expected official EIA HTTPS API");
  if(key)url.searchParams.set("api_key",key);
  url.searchParams.set("data[0]","value");
  url.searchParams.set("facets[series][]",SERIES);
  url.searchParams.set("frequency","weekly");
  url.searchParams.set("length","400");
  url.searchParams.set("offset","0");
  url.searchParams.set("sort[0][column]","period");
  url.searchParams.set("sort[0][direction]","desc");
  stage="EIA_REQUEST";
  const res=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(15000)});
  if(!res.ok)return NextResponse.json({status:"EIA_HTTP_ERROR",upstreamStatus:res.status,researchOnly:true,decision:"NO_TRADE"},{status:502});
  stage="RESPONSE_JSON";
  const data=await res.json();
  stage="RESPONSE_SCHEMA";
  const rows=data?.response?.data;
  if(!Array.isArray(rows))throw new Error("Missing EIA data");
  stage="SERIES_VALIDATION";
  const map=new Map<string,number>();
  for(const r of rows){
   if(r.series!==SERIES||String(r.units??"").toLowerCase()!=="bcf")continue;
   if(typeof r.period!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(r.period)||!Number.isFinite(date(r.period))||r.value===null||r.value===undefined||String(r.value).trim()==="")continue;
   const v=Number(r.value);if(!Number.isFinite(v)||v<0)continue;
   if(map.has(r.period)&&map.get(r.period)!==v)throw new Error("Conflicting storage observations");
   map.set(r.period,v);
  }
  const history=Array.from(map,([period,value])=>({period,value})).sort((a,b)=>b.period.localeCompare(a.period));
  if(!history.length)return NextResponse.json({status:"SERIES_UNVERIFIED",expectedSeries:SERIES,expectedUnits:"Bcf",researchOnly:true,decision:"NO_TRADE"},{status:422});
  const latest=history[0], t=date(latest.period);
  const prior=history.find(r=>date(r.period)===t-7*DAY);
  const baseline=Array.from({length:5},(_,i)=>history.find(r=>date(r.period)===t-(i+1)*364*DAY)??null);
  const avg=baseline.every(r=>r!==null)?baseline.reduce((s,r)=>s+(r?.value??0),0)/5:null;
  return NextResponse.json({status:"OK",researchOnly:true,decision:"NO_TRADE",source:"US EIA",series:SERIES,units:"Bcf",asOf:new Date().toISOString(),latest,prior:prior??null,weeklyChange:prior?latest.value-prior.value:null,baselineMethod:"Five observations at exact 52-week offsets; research proxy, not official EIA five-year average",baseline,baselineAverage:avg,surplus:avg===null?null:latest.value-avg,surplusPercent:avg===null||avg===0?null:100*(latest.value-avg)/avg,ageDays:Math.floor((Date.now()-t)/DAY),historyCount:history.length,history:history.slice(0,60),consensus:null,publicationTime:null,note:"Week ending is not publication time. No market impact or trade inference."});
 }catch{return NextResponse.json({status:"UPSTREAM_OR_VALIDATION_ERROR",stage,researchOnly:true,decision:"NO_TRADE"},{status:502});}
}
