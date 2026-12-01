export type FactorKind = "weather_forecast"|"weather_observed"|"storage"|"positioning"|"production"
  |"consumption"|"lng_exports"|"nymex"|"usd_inr";

export type FactorVintage = {
  kind:FactorKind; series:string; period:string; value:number;
  availableAt:string|null; vintage:string; source:string;
};

function instant(value:string|null) {
  return value&&/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):NaN;
}

/** Select the newest known revision of each observation at the supplied cutoff. */
export function availableVintages(rows:readonly FactorVintage[], cutoff:string) {
  const at=instant(cutoff);
  if(!Number.isFinite(at))throw Error("Invalid study cutoff");
  const available=new Map<string,FactorVintage>();
  let unknown=0, future=0;
  for(const row of rows){
    const published=instant(row.availableAt);
    if(!Number.isFinite(published)||!Number.isFinite(row.value)||!row.source.trim()||
      !row.series.trim()||!row.vintage.trim()||!row.period.trim()){
      unknown++;continue;
    }
    if(published>at){future++;continue;}
    const key=JSON.stringify([row.kind,row.series,row.period]);
    const prior=available.get(key);
    const priorAt=instant(prior?.availableAt??null);
    if(prior&&published===priorAt&&row.value!==prior.value)throw Error("Conflicting same-time revisions");
    if(!prior||published>priorAt)available.set(key,row);
  }
  return {known:[...available.values()],unknown,future};
}

export function weightedDegreeDays(
  kind:"weather_forecast"|"weather_observed",
  values:readonly {region:string;kind:FactorKind;period:string;hdd:number;cdd:number}[],
  weights:readonly {region:string;weight:number;source:string}[],
) {
  if(!weights.length||new Set(weights.map(w=>w.region)).size!==weights.length
    ||new Set(values.map(v=>v.region)).size!==values.length
    ||new Set(values.map(v=>v.period)).size!==1||values.some(v=>v.kind!==kind)){
    throw Error("Weather periods, regions or evidence type are incompatible");
  }
  const mapping=new Map(values.map(value=>[value.region,value]));
  let hdd=0,cdd=0,total=0;
  for(const weight of weights){
    if(!Number.isFinite(weight.weight)||weight.weight<=0||!weight.source.trim())throw Error("Invalid frozen regional weight");
    const point=mapping.get(weight.region);
    if(!point||![point.hdd,point.cdd].every(v=>Number.isFinite(v)&&v>=0))return null;
    total+=weight.weight;
    hdd+=weight.weight*point.hdd;
    cdd+=weight.weight*point.cdd;
  }
  return {kind,period:values[0].period,hdd:hdd/total,cdd:cdd/total,regions:weights.length};
}
