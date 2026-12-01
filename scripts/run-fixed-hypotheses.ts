import {readFileSync} from "node:fs";
import {runG02, type ResearchBar} from "../lib/g02-research";

const path=process.argv[2];
if(!path) throw Error("Supply the reconciled MCX input JSON");
const {rows}=JSON.parse(readFileSync(path,"utf8")) as {rows:ResearchBar[]};
const replay=runG02(rows,[],[],"FIXED_HYPOTHESES","LEGACY",undefined,{
 calendarDays:4,roundTripSlippagePoints:0.4,roundTripFeesInr:100,minPriorVolumeLots:1,
});
console.log(JSON.stringify({qualification:"DEVELOPMENT_ONLY",replay},null,2));
