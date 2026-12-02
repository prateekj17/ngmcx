import {flightVolatility} from "./flight-volatility";
import type {FeedMode,FlightObservation} from "./upstox-flight";

export type FlightQuery = <T>(statement:string, params?:unknown[])=>Promise<T[]>;

export async function migrateFlight(query:FlightQuery) {
  await query(`CREATE TABLE IF NOT EXISTS falcon_flight_daily (
    sequence BIGSERIAL PRIMARY KEY,
    mode TEXT NOT NULL CHECK (mode IN ('SYNTHETIC','UPSTOX_HISTORICAL')),
    mapping_version TEXT NOT NULL,
    instrument TEXT NOT NULL,
    session DATE NOT NULL,
    content_hash TEXT NOT NULL CHECK (content_hash ~ '^[a-f0-9]{64}$'),
    record JSONB NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (mode,mapping_version,instrument,session,content_hash)
  )`);
}

export async function persistFlight(query:FlightQuery, observations:FlightObservation[]) {
  return query<{sequence:string}>(`INSERT INTO falcon_flight_daily (mode,mapping_version,instrument,session,content_hash,record)
    SELECT row->>'mode',row->>'mappingVersion',row->>'key',(row->>'day')::date,row->>'hash',row
    FROM jsonb_array_elements($1::jsonb) AS scan(row)
    ON CONFLICT (mode,mapping_version,instrument,session,content_hash) DO NOTHING
    RETURNING sequence`,[JSON.stringify(observations)]);
}

type Stored = {record:FlightObservation; received_at:string};

export async function readFlight(query:FlightQuery, mode:FeedMode, version:string) {
  return query<Stored>(`WITH sessions AS (
      SELECT DISTINCT ON (instrument,session) instrument,session,record,received_at FROM falcon_flight_daily
      WHERE mode=$1 AND mapping_version=$2
      ORDER BY instrument,session,sequence DESC
    ), bounded AS (
      SELECT *,row_number() OVER (PARTITION BY instrument ORDER BY session DESC) AS rank FROM sessions
    )
    SELECT record,received_at::text FROM bounded WHERE rank<=60 ORDER BY instrument,session`,[mode,version]);
}

// A descriptive research view. Outcome availability and frozen model acceptance remain separate.
export function summarizeFlight(rows:Stored[]) {
  const byContract = new Map<string,Stored[]>();
  for (const row of rows) {
    const series=byContract.get(row.record.key)??[];
    series.push(row);
    byContract.set(row.record.key,series);
  }
  return [...byContract.values()].map(series=>{
    const latest=series[series.length-1];
    const {key,product,slot,expiry,day,open,high,low,close,volume,oi,observedAt}=latest.record;
    const trailing=series.slice(-20);
    const sma20=trailing.length===20 ? trailing.reduce((sum,row)=>sum+row.record.close,0)/20 : null;
    return {key,product,slot,expiry,day,open,high,low,close,volume,oi,observedAt,receivedAt:latest.received_at,
      sessions:series.length,sma20,sessionRange:high-low,volatility:flightVolatility(series.map(row=>row.record))};
  });
}
export type FlightSummary = ReturnType<typeof summarizeFlight>;
