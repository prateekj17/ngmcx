import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
export const dynamic = "force-dynamic";
export async function GET() {
 const now = new Date();
 const today = new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const events = [];
 for (const [model,hours] of [["GFS",[0,6,12,18]],["GEFS",[0,6,12,18]],["ECMWF",[0,12]]] as const) {
  const cycles = [];
  for(let d=0;d<=2;d++) for(const h of hours){
   const t=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()+d,h));
   if(t>now) cycles.push(t.toISOString());
  }
  events.push({name:model,kind:"MODEL_INITIALIZATION",next:cycles.sort()[0],status:"NOMINAL_NOT_PUBLICATION",source:model==="ECMWF"?"https://www.ecmwf.int/":"https://www.ncep.noaa.gov/"});
 }
 const eiaNext="2026-12-03T15:30:00Z";
 if(Date.parse(eiaNext)>now.valueOf()){
  events.push({name:"EIA storage",kind:"SCHEDULED_PUBLICATION",next:eiaNext,status:"OFFICIAL_SCHEDULE",
   source:"https://ir.eia.gov/ngs/schedule.html"});
 }
 const pending=[
 {name:"EIA storage",source:"https://ir.eia.gov/ngs/schedule.html"},
 {name:"CFTC positioning",source:"https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm"},
 {name:"NYMEX expiry",source:"https://www.cmegroup.com/markets/energy/natural-gas/natural-gas.calendar.html"},
 {name:"MCX trading sessions and settlement",source:"https://www.mcxindia.com/"},
 {name:"NYMEX trading sessions and settlement",source:"https://www.cmegroup.com/"}
 ].filter(event=>event.name!=="EIA storage"||Date.parse(eiaNext)<=now.valueOf()).map(e=>({...e,status:"OFFICIAL_SCHEDULE_PENDING",next:null}));
 let contracts:unknown[]=[]; let inventoryStatus="AVAILABLE";
 try {
  const sql=getDb();
  contracts=await sql`SELECT symbol,expiry::text AS expiry,MAX(day)::text AS last_observation FROM falcon_mcx_history WHERE expiry >= ${today}::date GROUP BY symbol,expiry ORDER BY expiry,symbol`;
  if(!contracts.length) inventoryStatus="EMPTY";
 } catch {inventoryStatus="UNAVAILABLE";}
 return NextResponse.json({status:"FOUNDATION",research_only:true,decision:"NO_TRADE",asOf:now.toISOString(),timezone:"Asia/Kolkata",events,pending,mcx:{status:inventoryStatus,source:"Historical MCX inventory; not independently verified exchange calendar",contracts},releaseDetection:"NOT_IMPLEMENTED"},{headers:{"Cache-Control":"no-store"}});
}
