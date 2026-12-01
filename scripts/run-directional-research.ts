import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {runG02,strategySets,bearishHypotheses,type ClosedStrategyTrade,type ResearchBar,
  type DirectionalReplayOptions,type DailyReference,type ExecutionException} from "../lib/g02-research";

type Closed = ClosedStrategyTrade;
type Read = {rows:ResearchBar[];sha256:string;supplement:{sha256:string}};
const [barsPath,eiaPath,fxPath]=process.argv.slice(2);
if(!barsPath||!eiaPath||!fxPath)throw Error("Supply reconciled MCX, archived EIA and FRED evidence");
const read=(s:string)=>readFileSync(s,"utf8");
const digest=(s:string)=>createHash("sha256").update(s).digest("hex");
const input=read(barsPath), eia=read(eiaPath), fx=read(fxPath);
const {rows,sha256,supplement}=JSON.parse(input) as Read;
const us:DailyReference[]=(JSON.parse(eia).rows as {series:string;day:string;price:number}[])
  .filter(row=>row.series==="RNGC1").map(row=>({day:row.day,value:row.price}));
const [header,...rates]=fx.trim().split(/\r?\n/);
if(header!=="observation_date,DEXINUS"&&header!=="DATE,DEXINUS")throw Error("Unexpected FX header");
const referenceFx:DailyReference[]=rates.flatMap(line=>{
 const [day,value]=line.split(",");
 return value==="."||value===""?[]:[{day,value:Number(value)}];
});
for(const source of [us,referenceFx]){
 if(!source.length||new Set(source.map(x=>x.day)).size!==source.length||
   source.some(x=>!/^\d{4}-\d{2}-\d{2}$/.test(x.day)||!Number.isFinite(x.value)||x.value<=0)){
   throw Error("Invalid public reference series");
 }
 source.sort((a,b)=>a.day.localeCompare(b.day));
}
const through=[us.at(-1)!.day,referenceFx.at(-1)!.day].sort()[0];
const settings={calendarDays:4,roundTripSlippagePoints:0.4,roundTripFeesInr:100,minPriorVolumeLots:1};
const sides=["COMBINED","LONG","SHORT"] as const;
const cohorts=["development","validation","examined_2026"] as const;
const cohort=(day:string)=>day<"2025-01-01"?"development":day<"2026-01-01"?"validation":"examined_2026";

function metrics(trades:Closed[],field:"netInr"|"stressNetInr"){
 let net=0,peak=0,drawdown=0,wins=0,gains=0,losses=0;
 for(const trade of [...trades].sort((a,b)=>a.exitDay.localeCompare(b.exitDay))){
   const value=trade[field];
   net+=value;peak=Math.max(peak,net);drawdown=Math.max(drawdown,peak-net);
   if(value>0){wins++;gains+=value;}
   else if(value<0)losses-=value;
 }
 return {trades:trades.length,winRate:trades.length?wins/trades.length:null,
   expectancyInr:trades.length?net/trades.length:null,profitFactor:losses?gains/losses:null,
   netInr:net,drawdownInr:drawdown};
}
const stats=(trades:Closed[])=>({base:metrics(trades,"netInr"),stressed:metrics(trades,"stressNetInr")});

const summary:object[]=[], regimes:object[]=[], audit:object[]=[];
function run(sample:string,mode:keyof typeof strategySets,portfolio:typeof sides[number],options:DirectionalReplayOptions){
 const publicReference=sample==="PUBLIC_REFERENCE";
 const closed:Closed[]=[];
 const exceptions:ExecutionException[]=[];
 const result=runG02(publicReference?rows.filter(row=>row.day<=through):rows,
  publicReference?us:[],publicReference?referenceFx:[],mode,"LEGACY",exceptions,
  publicReference?undefined:settings,undefined,trade=>closed.push(trade),undefined,options);
 const product=options.product??"MIXED";
 audit.push({sample,product,portfolio,coverage:result.coverage,integrity:result.integrity,
   selectedDays:result.audit.selectedDays,exceptions:exceptions.length,closed:closed.length});
 const names=[...strategySets[mode],...(options.includeBearishHypotheses?bearishHypotheses:[]),"cash"];
 const horizons=options.horizon?[5]:mode==="FIXED_HYPOTHESES"?[1,5,10]:[1,2,3,5,10];
 for(const name of names)for(const horizon of horizons)for(const period of cohorts){
   if(publicReference&&period!=="development")continue;
   if(options.product==="NATGASMINI"&&period==="development"&&result.audit.selectedDays===0)continue;
   const relevant=closed.filter(t=>t.strategy===name&&t.horizon===horizon&&cohort(t.entryDay)===period);
   const dimensions={sample,product,portfolio,strategy:name,horizon,period};
   summary.push({...dimensions,slice:"PORTFOLIO",...stats(relevant)});
   if(portfolio==="COMBINED"&&name!=="cash"){
     for(const side of ["LONG","SHORT"] as const){
       summary.push({...dimensions,slice:side,...stats(relevant.filter(t=>side==="LONG"?t.side===1:t.side===-1))});
     }
   }
   if(horizon!==5||name==="cash"||!relevant.length)continue;
   for(const [dimension,labels] of Object.entries({
     trend:["BULLISH","BEARISH","SIDEWAYS"],regime:["HIGH_VOL","STANDARD_VOL"],season:["WINTER","OTHER"],
   }) as ["trend"|"regime"|"season",string[]][]){
     for(const label of labels){
       const subset=relevant.filter(t=>t[dimension]===label);
       if(subset.length)regimes.push({...dimensions,dimension,label,...stats(subset)});
     }
   }
 }
}

for(const side of sides){
 run("RECONCILED_TECHNICAL","TECHNICAL_ONLY",side,{side});
 run("RECONCILED_FIXED","FIXED_HYPOTHESES",side,{side});
 run("PUBLIC_REFERENCE","FULL",side,{side});
 for(const product of [undefined,"NATURALGAS","NATGASMINI"] as const){
   run("BEARISH_SUPPLEMENT","FIXED_HYPOTHESES",side,{side,product,includeBearishHypotheses:true,horizon:5});
 }
}
console.log(JSON.stringify({status:"EXPLORED_HISTORY_ONLY",publicReferenceThrough:through,
 mcxOriginalSha256:sha256,mcxSupplementSha256:supplement.sha256,
 reconciledInputSha256:digest(input),eiaSha256:digest(eia),fxSha256:digest(fx),
 bearishFundamentals:"PUBLICATION_EVIDENCE_UNAVAILABLE",audit,summary,regimes},null,2));
