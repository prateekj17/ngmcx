import {NextResponse} from "next/server";
import {neon} from "@neondatabase/serverless";
import {readFlight,summarizeFlight,type FlightQuery} from "@/lib/flight-ledger";

export const dynamic="force-dynamic";

export async function GET() {
  const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  const mode=process.env.FALCON_FLIGHT_MODE;
  const version=process.env.FALCON_FLIGHT_MAPPING_HASH??"";
  if ((mode!=="SYNTHETIC" && mode!=="UPSTOX_HISTORICAL") || !/^[a-f0-9]{64}$/.test(version) ||
    (mode==="UPSTOX_HISTORICAL" && (process.env.MCX_DATA_AUTHORIZED!=="true" || !process.env.FALCON_UPSTOX_CLOUD_APPROVAL?.trim()))) return reply({status:"DISABLED"},503);
  try {
    const url=process.env.FALCON_FLIGHT_DATABASE_URL;
    if (!url) return reply({status:"DISABLED"},503);
    const db=neon(url);
    const query:FlightQuery=async <T>(statement:string,params?:unknown[]) => await db.query(statement,params) as T[];
    const contracts=summarizeFlight(await readFlight(query,mode,version));
    if (contracts.length!==4) return reply({status:"INCOMPLETE"},503);
    return reply({status:"AVAILABLE",mode,contracts});
  } catch {
    return reply({status:"UNAVAILABLE"},503);
  }
}
