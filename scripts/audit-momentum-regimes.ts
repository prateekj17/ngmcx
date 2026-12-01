import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {runG02,type ResearchBar,type ClosedStrategyTrade} from "../lib/g02-research";

const path=process.argv[2];
if(!path)throw Error("Supply the reconciled Cycle 3 MCX input");
const raw=readFileSync(path);
const {rows,sha256,supplement}=JSON.parse(raw.toString("utf8")) as {rows:ResearchBar[];sha256:string;supplement:{sha256:string}};
const trades:ClosedStrategyTrade[]=[];
runG02(rows,[],[],"FIXED_HYPOTHESES","LEGACY",undefined,{
 calendarDays:4,roundTripSlippagePoints:0.4,roundTripFeesInr:100,minPriorVolumeLots:1,
},undefined,trade=>{if(trade.strategy==="momentum_20"&&trade.horizon===5&&trade.entryDay>="2025-01-01")trades.push(trade);});
const groups=new Map<string,{trades:number;netInr:number;stressNetInr:number;wins:number}>();
for(const trade of trades){
 const month=Number(trade.entryDay.slice(5,7));
 const bucket=[trade.entryDay.slice(0,4),month>=11||month<=2?"WINTER":"OTHER",
  trade.regime,trade.side===1?"LONG":"SHORT"].join("|");
 const group=groups.get(bucket)??{trades:0,netInr:0,stressNetInr:0,wins:0};
 group.trades++; group.netInr+=trade.netInr; group.stressNetInr+=trade.stressNetInr;
 if(trade.netInr>0)group.wins++;
 groups.set(bucket,group);
}
console.log(JSON.stringify({originalSha256:sha256,supplementSha256:supplement.sha256,
 inputSha256:createHash("sha256").update(raw).digest("hex"),
 qualification:"EXAMINED_DATA_DESCRIPTIVE_ONLY",groups:Object.fromEntries(groups)},null,2));
