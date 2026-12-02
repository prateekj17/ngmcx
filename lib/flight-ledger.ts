import {flightVolatility} from "./flight-volatility";
import {isDay,type FeedMode,type FlightObservation} from "./upstox-flight";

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
    received_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
  )`);
  await query(`DO $$ DECLARE constraint_name text; BEGIN
    SELECT conname INTO constraint_name FROM pg_constraint
    WHERE conrelid='falcon_flight_daily'::regclass AND contype='u'
      AND pg_get_constraintdef(oid)='UNIQUE (mode, mapping_version, instrument, session, content_hash)';
    IF constraint_name IS NOT NULL THEN
      EXECUTE format('ALTER TABLE falcon_flight_daily DROP CONSTRAINT %I',constraint_name);
    END IF;
  END $$`);
  await query(`CREATE INDEX IF NOT EXISTS falcon_flight_daily_order ON falcon_flight_daily
    (mode,mapping_version,instrument,session,sequence DESC)`);

}

export async function persistFlight(query:FlightQuery, observations:FlightObservation[]) {
  return query<{sequence:string}>(`INSERT INTO falcon_flight_daily (mode,mapping_version,instrument,session,content_hash,record)
    SELECT row->>'mode',row->>'mappingVersion',row->>'key',(row->>'day')::date,row->>'hash',row
    FROM jsonb_array_elements($1::jsonb) AS scan(row)
    WHERE (row->>'hash') IS DISTINCT FROM (
      SELECT content_hash FROM falcon_flight_daily
      WHERE mode=row->>'mode' AND mapping_version=row->>'mappingVersion' AND instrument=row->>'key'
        AND session=(row->>'day')::date ORDER BY sequence DESC LIMIT 1
    )
    RETURNING sequence`,[JSON.stringify(observations)]);
}

type Stored = {record:FlightObservation; received_at:string; unresolved?:boolean};

export async function readFlight(query:FlightQuery, mode:FeedMode, version:string) {
  return query<Stored>(`WITH sessions AS (
      SELECT DISTINCT ON (instrument,session) instrument,session,record,received_at,
        ($1<>'SYNTHETIC' AND min(content_hash) OVER revisions <> max(content_hash) OVER revisions) AS unresolved
      FROM falcon_flight_daily
      WHERE mode=$1 AND mapping_version=$2
      WINDOW revisions AS (PARTITION BY instrument,session)
      ORDER BY instrument,session,sequence DESC
    ), bounded AS (
      SELECT *,row_number() OVER (PARTITION BY instrument ORDER BY session DESC) AS rank FROM sessions
    )
    SELECT record,received_at::text,unresolved FROM bounded WHERE rank<=60 ORDER BY instrument,session`,[mode,version]);
}

// A descriptive research view. Outcome availability and frozen model acceptance remain separate.
export function summarizeFlight(rows:Stored[]) {
  const byContract = new Map<string,Stored[]>();
  for (const row of rows) {
    const record=row.record;
    if (!record || !isDay(record.day) || !isDay(record.expiry) || record.day>=record.expiry ||
      ![record.open,record.high,record.low,record.close].every(price=>Number.isFinite(price)&&price>0) ||
      record.low>Math.min(record.open,record.close)||record.high<Math.max(record.open,record.close)||
      !Number.isSafeInteger(record.volume)||record.volume<0) throw Error("Invalid persisted daily observation");
    const series=byContract.get(record.key)??[];
    series.push(row);
    byContract.set(row.record.key,series);
  }
  return [...byContract.values()].map(series=>{
    const latest=series[series.length-1];
    const {key,product,slot,expiry,day,open,high,low,close,volume,oi,observedAt}=latest.record;
    const trailing=series.slice(-20);
    const unresolved=series.some(row=>row.unresolved);
    const sma20=!unresolved&&trailing.length===20 ? trailing.reduce((sum,row)=>sum+row.record.close,0)/20 : null;
    return {key,product,slot,expiry,day,open,high,low,close,volume,oi,observedAt,receivedAt:latest.received_at,
      sessions:series.length,unresolved,sma20,sessionRange:high-low,volatility:unresolved?null:flightVolatility(series.map(row=>row.record))};
  });
}
export type FlightSummary = ReturnType<typeof summarizeFlight>;
