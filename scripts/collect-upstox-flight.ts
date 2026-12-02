import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {neon} from "@neondatabase/serverless";
import {collectFlightBatch} from "../lib/upstox-flight";
import {migrateFlight,persistFlight,type FlightQuery} from "../lib/flight-ledger";

async function main(){
  const [manifestPath,from,through]=process.argv.slice(2);
  const url=process.env.FALCON_FLIGHT_DATABASE_URL;
  if (!manifestPath || !from || !through || !url || !process.env.UPSTOX_ANALYTICS_TOKEN ||
      (process.env.MCX_DATA_AUTHORIZED!=="true" || !process.env.FALCON_UPSTOX_CLOUD_APPROVAL?.trim())) throw Error("Collector authorization or configuration missing");
  const bytes=await readFile(manifestPath);
  const version=createHash("sha256").update(bytes).digest("hex");
  if (version!==process.env.FALCON_FLIGHT_MAPPING_HASH) throw Error("Reviewed manifest hash mismatch");
  const manifest=JSON.parse(bytes.toString("utf8"));
  if (!Array.isArray(manifest.sessions)) throw Error("Reviewed session calendar missing");
  if (!manifest.sessions.every((day: unknown)=>typeof day==="string") || through<from ||
      Date.parse(through)-Date.parse(from)>29*86400000) throw Error("Invalid collection window");
  const todayIst=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
  const observations=await collectFlightBatch({mapping:manifest.contracts,mappingVersion:version,from,through,todayIst,
    expectedSessions:manifest.sessions.filter((day:string)=>day>=from&&day<=through),
    mode:"UPSTOX_HISTORICAL",analyticsToken:process.env.UPSTOX_ANALYTICS_TOKEN});
  const sql=neon(url);
  const query:FlightQuery=async <T>(statement:string,params?:unknown[])=>await sql.query(statement,params) as T[];
  await migrateFlight(query);
  const inserted=await persistFlight(query,observations);
  console.log(`Collected ${observations.length} completed candles, inserted ${inserted.length} new versions.`);
}

main().catch(()=>{
  console.error("Collection failed. Check the reviewed manifest, authorization, upstream response and staging connectivity.");
  process.exitCode=1;
});
