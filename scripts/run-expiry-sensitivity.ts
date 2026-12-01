import { readFileSync } from "node:fs";
import { runG02, type ExecutionException, type ResearchBar } from "../lib/g02-research";

const path = process.argv[2];
if (!path) throw Error("Supply audited G02 input JSON");
const {rows} = JSON.parse(readFileSync(path,"utf8")) as {rows:ResearchBar[]};
const scenarios = [2, 4, 7].map(calendarDays=>{
  const exceptions: ExecutionException[] = [];
  const result=runG02(rows,[],[],"TECHNICAL_ONLY","LEGACY",exceptions,{
    calendarDays,roundTripSlippagePoints:0.4,roundTripFeesInr:100,minPriorVolumeLots:1,
  });
  return {...result,exceptions};
});
console.log(JSON.stringify({qualification:"EXPLORATORY_ONLY",scenarios},null,2));
