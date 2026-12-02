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
    const contracts=await readIntraday(query,{...config,mode,cutoff:mode==="SYNTHETIC"?config.cutoff:Math.floor(Date.now()/1000)});
    return reply({status:"AVAILABLE",mode,contracts});
  }catch{return reply({status:"UNAVAILABLE"},503);}
}
