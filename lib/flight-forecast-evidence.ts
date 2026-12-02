import type {FlightQuery} from "./flight-ledger";
import {isDay} from "./upstox-flight";
import {gaussianBand95} from "./flight-volatility";

type Target={id:string;contract:string;product:"NATURALGAS"|"NATGASMINI";session:string};
export type SyntheticForecast=Target&{asOf:number;variance:number;inputHash:string;model:"EWMA_094";openAt:number;closeAt:number};
export type SyntheticOutcome=Target&{availableAt:number;open:number;close:number};

export async function migrateForecastEvidence(query:FlightQuery){
  await query(`CREATE TABLE IF NOT EXISTS falcon_frr_synthetic_evidence (
    kind TEXT NOT NULL CHECK(kind IN ('FORECAST','OUTCOME')), forecast_id TEXT NOT NULL,
    payload JSONB NOT NULL, PRIMARY KEY(kind,forecast_id)
  )`);
}
export async function recordForecastEvidence(query:FlightQuery,forecast:SyntheticForecast,outcome?:SyntheticOutcome){
  const {id,contract,product,session,asOf,openAt,closeAt,variance,inputHash,model}=forecast;
  const clock=(value:number)=>Number.isSafeInteger(value)&&value>0&&value<8.64e15;
  if(!/^[a-f0-9]{64}$/.test(id)||!/^MCX_FO\|\d+$/.test(contract)||
    (product!=="NATURALGAS"&&product!=="NATGASMINI")||!isDay(session)||
    ![asOf,openAt,closeAt].every(clock)||asOf>=openAt||openAt>=closeAt||
    new Date(openAt+19800000).toISOString().slice(0,10)!==session||
    !/^[a-f0-9]{64}$/.test(inputHash)||model!=="EWMA_094"||!Number.isFinite(variance)||variance<=0)
    throw Error("Invalid synthetic forecast");
  if(outcome&&(
    outcome.id!==id||outcome.contract!==contract||outcome.product!==product||outcome.session!==session||
    !clock(outcome.availableAt)||outcome.availableAt<closeAt||
    ![outcome.open,outcome.close].every(price=>Number.isFinite(price)&&price>0)))
    throw Error("Outcome identity or clock mismatch");
  const payload=JSON.stringify(forecast);
  if(!outcome){
    await query(`INSERT INTO falcon_frr_synthetic_evidence VALUES ('FORECAST',$1,$2::jsonb)
      ON CONFLICT DO NOTHING`,[id,payload]);
  }
  const [accepted]=await query<{matching:boolean}>(`SELECT payload=$2::jsonb AS matching
    FROM falcon_frr_synthetic_evidence WHERE kind='FORECAST' AND forecast_id=$1`,[id,payload]);
  if(!accepted?.matching)throw Error("Forecast missing or immutable");
  if(!outcome)return {status:"PENDING" as const,sizing:null};
  const realized=100*(Math.log(outcome.close)-Math.log(outcome.open));
  const qlike=Math.log(variance)+realized**2/variance;
  if(!Number.isFinite(qlike))throw Error("Invalid synthetic score");
  const record=JSON.stringify({outcome,realized,qlike,covered95:Math.abs(realized)<=gaussianBand95(variance)});
  await query(`INSERT INTO falcon_frr_synthetic_evidence VALUES ('OUTCOME',$1,$2::jsonb)
    ON CONFLICT DO NOTHING`,[id,record]);
  const [acceptedOutcome]=await query<{matching:boolean}>(`SELECT payload=$2::jsonb AS matching
    FROM falcon_frr_synthetic_evidence WHERE kind='OUTCOME' AND forecast_id=$1`,[id,record]);
  if(!acceptedOutcome?.matching)throw Error("Outcome immutable");
  return {status:"SCORED_SYNTHETIC" as const,realized,qlike,sizing:null};
}
