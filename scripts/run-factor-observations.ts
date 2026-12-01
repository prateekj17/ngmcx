import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { availableVintages, type FactorVintage, type FactorKind } from "../lib/factor-vintages";

type Outcome = {cutoff:string; observedAt:string; returnPct:number; source:string};
const path=process.argv[2];
if(!path)throw Error("Supply a factor study manifest");
const raw=readFileSync(path);
const {factor,series,observations,outcomes}=JSON.parse(raw.toString("utf8")) as {
 factor:FactorKind; series:string; observations:FactorVintage[]; outcomes:Outcome[];
};
const time=(value:string)=>/T.*(?:Z|[+-]\d\d:\d\d)$/.test(value)?Date.parse(value):NaN;
const ordered=[...outcomes].sort((a,b)=>time(a.cutoff)-time(b.cutoff));
const selected=observations.filter(row=>row.kind===factor&&row.series===series);
const joined:{signal:number;outcome:number}[]=[];
let previousEnd=-Infinity;
let missing=0;
for(const outcome of ordered){
 const cutoff=time(outcome.cutoff), observedAt=time(outcome.observedAt);
 if(!Number.isFinite(cutoff)||!Number.isFinite(observedAt)||observedAt<=cutoff||cutoff<previousEnd
  ||!Number.isFinite(outcome.returnPct)||!outcome.source.trim()){
  throw Error("Outcome windows must be timestamped, sourced and nonoverlapping");
 }
 previousEnd=observedAt;
 const known=availableVintages(selected,outcome.cutoff).known.sort((a,b)=>b.period.localeCompare(a.period));
 if(known.length<2){missing++;continue;}
 joined.push({signal:known[0].value-known[1].value,outcome:outcome.returnPct});
}
const up=joined.filter(row=>row.signal>0),down=joined.filter(row=>row.signal<0);
const mean=(rows:typeof joined)=>rows.length?rows.reduce((sum,r)=>sum+r.outcome,0)/rows.length:null;
console.log(JSON.stringify({
 factor,series,manifestSha256:createHash("sha256").update(raw).digest("hex"),
 qualification:"DESCRIPTIVE_ASSOCIATION_ONLY", status:joined.length?"OBSERVED_ASSOCIATION":"EVIDENCE_UNAVAILABLE",
 matched:joined.length,missing,up:{count:up.length,meanReturnPct:mean(up)},
 down:{count:down.length,meanReturnPct:mean(down)},unchanged:joined.length-up.length-down.length,
},null,2));
