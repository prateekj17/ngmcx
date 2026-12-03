import {NextResponse} from "next/server";
import {neon} from "@neondatabase/serverless";
import type {FlightQuery} from "@/lib/flight-ledger";
import {readIntraday} from "@/lib/flight-intraday";

export const dynamic="force-dynamic";

export async function GET(){
  const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  const url=process.env.FALCON_INTRADAY_DATABASE_URL;
  const raw=process.env.FALCON_INTRADAY_SESSION;
  const mode=process.env.FALCON_INTRADAY_MODE;
  if(!url||!raw||(mode!=="SYNTHETIC"&&mode!=="UPSTOX_HISTORICAL")||
    (mode==="UPSTOX_HISTORICAL"&&(process.env.MCX_DATA_AUTHORIZED!=="true"||!process.env.FALCON_UPSTOX_CLOUD_APPROVAL?.trim())))
    return reply({status:"DISABLED"},503);
  try{
    const config=JSON.parse(raw);
    const db=neon(url);
    const query:FlightQuery=async <T>(statement:string,args?:unknown[])=>await db.query(statement,args) as T[];
    const {start,end,contracts:keys,cutoff,cutoffMs}=config;
    if(mode==="SYNTHETIC"&&(cutoff===undefined)===(cutoffMs===undefined))
      return reply({status:"UNAVAILABLE"},503);
    const clock=mode==="UPSTOX_HISTORICAL"?{cutoffMs:Date.now()}:
      cutoffMs===undefined?{cutoff}:{cutoffMs};
    const contracts=await readIntraday(query,{start,end,contracts:keys,mode,requireBinding:true,...clock});
    // start/end describe journal coverage. A separately reviewed exchange open anchors higher frames.
    const open=config.reviewedSessionOpen;
    const reviewedOpen=Number.isSafeInteger(open)&&open>0&&open%60===0&&open<=start&&
      Math.floor((open+19800)/86400)===Math.floor((start+19800)/86400)?Number(open):null;
    return reply({status:"AVAILABLE",mode,contracts,session:{archiveStart:start,archiveEnd:end,reviewedOpen}});
  }catch{return reply({status:"UNAVAILABLE"},503);}
}
