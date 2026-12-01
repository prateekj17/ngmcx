export type ResearchBar={day:string;expiry:string;symbol:string;record:Record<string,unknown>};
export type StrategyIntent = {
 strategy:string; horizon:number; signalDay:string; entryDay:string; symbol:string; expiry:string; side:1|-1;
};
export type ClosedStrategyTrade = StrategyIntent & {exitDay:string; netInr:number; stressNetInr:number; regime:string; trend:"BULLISH"|"BEARISH"|"SIDEWAYS"; season:"WINTER"|"OTHER"};
export type DailyReference={day:string;value:number};

export type ExecutionException = {
 group:string;
 symbol:string;
 expiry:string;
 signalDay:string;
 plannedEntryDay:string|null;
 expectedDay:string|null;
 nextContractBarDay:string|null;
 lastUsableDay:string|null;
 reason:"DATASET_END"|"EXPIRY_BOUNDARY"|"MISSING_CONTRACT_BAR"|"INVALID_CONTRACT_BAR"|"INVALID_RISK";
 stage:"ENTRY"|"EXIT";
};

export type ExpirySensitivity = {
 calendarDays: number;
 roundTripSlippagePoints: number;
 roundTripFeesInr: number;
 minPriorVolumeLots: number;
};

export const strategySets = {
 FIXED_HYPOTHESES:["volatility_breakout","momentum_20","mean_reversion","winter_long","always_long"],
 TECHNICAL_ONLY:["trend_pullback","exhaustion_reversal","always_long"],
 FULL:["global_momentum","global_divergence","trend_pullback","exhaustion_reversal"],
} as const;
export const bearishHypotheses=["bearish_breakdown","bearish_momentum","resistance_rejection","always_short"] as const;
export type DirectionalReplayOptions={
 side:"LONG"|"SHORT"|"COMBINED";
 product?:"NATURALGAS"|"NATGASMINI";
 includeBearishHypotheses?:boolean;
 horizon?:5;
};

export function runG02(
 rows:readonly ResearchBar[], us:DailyReference[], fx:DailyReference[],
 mode:"FULL"|"TECHNICAL_ONLY"|"FIXED_HYPOTHESES"="FULL",
 cohort:"LEGACY"|"CALENDAR_YEAR"="LEGACY",
 exceptions?:ExecutionException[],
 sensitivity?:ExpirySensitivity,
 observeIntent?:(intent:StrategyIntent)=>void,
 observeClose?:(trade:ClosedStrategyTrade)=>void,
 observePlan?:(plan:Omit<StrategyIntent,"entryDay">&{averageRange:number})=>void,
 directional?:DirectionalReplayOptions,
) {
 if(sensitivity && (!Number.isInteger(sensitivity.calendarDays) || sensitivity.calendarDays<1
  || ![sensitivity.roundTripSlippagePoints,sensitivity.roundTripFeesInr,sensitivity.minPriorVolumeLots]
   .every(value=>Number.isFinite(value)&&value>=0))) throw Error("Invalid research execution assumptions");
 const sensitivityAudit={expiryEntriesSkipped:0,liquidityEntriesSkipped:0,preExpiryCloses:0,crossPeriodAttributed:0};
 const lag=(a:DailyReference[],day:string)=>{const b=a.filter(r=>r.day<day).slice(-2);return b.length===2&&(Date.parse(day)-Date.parse(b[1].day))/86400000<=4&&(Date.parse(b[1].day)-Date.parse(b[0].day))/86400000<=4?b:null;};
 const coverage={usable:0,missing:0};
 type Bar=ResearchBar;
 const groups=new Map<string,Bar[]>();
 for(const raw of rows){const r=raw as Bar;const key=r.symbol+"|"+r.expiry;const g=groups.get(key)||[];g.push(r);groups.set(key,g);}
 const valid=(r:Bar)=>{const a=r.record;const o=Number(a.Open),h=Number(a.High),l=Number(a.Low),c=Number(a.Close);return r.day<r.expiry&&a.execution_flag==="UNVERIFIED_EXECUTION"&&[a.Open,a.High,a.Low,a.Close].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0)&&l<=Math.min(o,c)&&h>=Math.max(o,c)&&Number(a["Volume(Lots)"])>0;};
 const universe=new Map<string,Bar>();
 const rank=(a:Bar)=>Number(a.record["Volume(Lots)"])*(a.symbol==="NATURALGAS"?1250:250);
 const oiRank=(a:Bar)=>Number(a.record["Open Interest(Lots)"])*(a.symbol==="NATURALGAS"?1250:250);
 const sessions=[...new Set([...groups.values()].flat().map(a=>a.day))].sort();
 const nextSession=new Map(sessions.slice(0,-1).map((d,i)=>[d,sessions[i+1]]));
 for(const g of groups.values())for(const a of g){
 if((directional?.product&&a.symbol!==directional.product)||!valid(a)||!Number.isFinite(rank(a))||!Number.isFinite(oiRank(a))||oiRank(a)<=0)continue;
 const b=universe.get(a.day);
 if(!b||rank(a)>rank(b)||(rank(a)===rank(b)&&oiRank(a)>oiRank(b)))universe.set(a.day,a);
 }
 const last=new Map<string,string>();
 const integrity={crossPeriod:0,missingEntry:0,missingExit:0,expiryExit:0,ambiguousBars:0,invalidRisk:0};
 const periodOf=(d:string)=>cohort==="CALENDAR_YEAR"?d.slice(0,4)
   :d<"2025-01-01"?"development":d<"2026-01-01"?"validation":"examined_2026";
 const names=[...strategySets[mode],...(directional?.includeBearishHypotheses?bearishHypotheses:[])];
 const horizons=directional?.horizon?[5]:mode==="FIXED_HYPOTHESES"?[1,5,10]:[1,2,3,5,10];
 const books:Record<string,{trades:number;wins:number;losses:number;net:number;peak:number;drawdown:number;stressNet:number;stressPeak:number;stressDrawdown:number;lastDay:string;overlapSkipped:number;unresolved:number;grossGain:number;grossLoss:number;sumNetSquared:number;topNet:number}>={};
 const audit={selectedDays:universe.size,insufficientHistory:0,invalidHistory:0,missingExecutionSignals:0,invalidExecutionSignals:0,pendingSignals:0};
 for(const a of universe.values()){const g=groups.get(a.symbol+"|"+a.expiry)!;if(g.indexOf(a)<20)audit.insufficientHistory++;}
 for(const c of [...universe.values()].sort((a,b)=>a.day.localeCompare(b.day))){
 const g=groups.get(c.symbol+"|"+c.expiry)!;
 const i=g.indexOf(c);if(i<20)continue;
 const p=g.slice(i-20,i);
 if(![...p,c].every(valid)){audit.invalidHistory++;continue;}
 const expected=nextSession.get(c.day);
 const close=Number(c.record.Close);
 const breakout=close>Math.max(...p.map(r=>Number(r.record.High)))?1:close<Math.min(...p.map(r=>Number(r.record.Low)))?-1:0;
 const closes=p.map(r=>Number(r.record.Close));
 const path=closes.slice(1).reduce((a,v,j)=>a+Math.abs(v-closes[j]),0);
 const efficiency=path? (closes[19]-closes[0])/path:0;
 const avgVol=p.reduce((a,r)=>a+Number(r.record["Volume(Lots)"]),0)/20;
 const oi=c.record["Open Interest(Lots)"],priorOI=p[19].record["Open Interest(Lots)"];
 const days=(Date.parse(c.expiry)-Date.parse(c.day))/86400000;
 const mean=closes.reduce((a,v)=>a+v,0)/20;
 const sd=Math.sqrt(closes.reduce((a,v)=>a+(v-mean)**2,0)/20);
 const ranges=p.map(r=>Number(r.record.High)-Number(r.record.Low));
 const recent=ranges.slice(-5).reduce((a,v)=>a+v,0)/5;
 const older=ranges.slice(0,15).reduce((a,v)=>a+v,0)/15;
 const upper=Math.max(...p.map(r=>Number(r.record.High))),lower=Math.min(...p.map(r=>Number(r.record.Low)));
 const high=Number(c.record.High),low=Number(c.record.Low),open=Number(c.record.Open);
 const span=high-low,avgRange=ranges.reduce((a,v)=>a+v,0)/20;
 const u=lag(us,c.day),f=lag(fx,c.day);
 if(!u||!f)coverage.missing++;else coverage.usable++;
 const ur=u&&f?u[1].value/u[0].value-1:0;
 const direction=Math.abs(ur)>=0.02?Math.sign(ur):0;
 const local=close/closes[19]-1;
 const mediumReturn=close/closes[0]-1;
 const month=Number(c.day.slice(5,7));
 const signals:Record<string,number>={
 volatility_breakout:older>0&&recent<=0.75*older?breakout:0,
 momentum_20:Math.abs(mediumReturn)>=0.05?Math.sign(mediumReturn):0,
 mean_reversion:older>0&&recent<=older&&sd>0&&Math.abs(close-mean)>=2*sd?Math.sign(mean-close):0,
 winter_long:month>=11||month<=2?1:0,
 always_long:1,
 always_short:-1,
 bearish_breakdown:breakout===-1&&older>0&&recent<=0.75*older?-1:0,
 bearish_momentum:mediumReturn<=-0.05?-1:0,
 resistance_rejection:span>0&&high>=upper&&close<upper&&close<open&&(close-low)/span<=0.25?-1:0,
 global_momentum:direction,
 global_divergence:direction&&direction*local<0?direction:0,
 trend_pullback:efficiency>=0.35&&close<closes[19]&&close>mean?1:efficiency<=-0.35&&close>closes[19]&&close<mean?-1:0,
 exhaustion_reversal:span>0&&avgRange>0&&span>=2*avgRange?(close<mean&&close>open&&(close-low)/span>=0.75?1:close>mean&&close<open&&(high-close)/span>=0.75?-1:0):0
 };
 for(const name of names)for(const horizon of horizons){
 const dir=signals[name];if(!dir||(directional?.side==="LONG"&&dir<0)||(directional?.side==="SHORT"&&dir>0))continue;
 if(observePlan)observePlan({strategy:name,horizon,signalDay:c.day,symbol:c.symbol,expiry:c.expiry,side:dir>0?1:-1,averageRange:avgRange});
 if(observeIntent&&expected&&expected<c.expiry){
  observeIntent({strategy:name,horizon,signalDay:c.day,entryDay:expected,symbol:c.symbol,expiry:c.expiry,side:dir>0?1:-1});
 }
 const period=periodOf(expected??c.day);
 const regime=older>0&&recent>=1.5*older?"HIGH_VOL":"STANDARD_VOL";
 const key=name+"|"+horizon+"|"+period+(mode==="FIXED_HYPOTHESES"?"|"+regime:"");
 const b=books[key]??(books[key]={trades:0,wins:0,losses:0,net:0,peak:0,drawdown:0,stressNet:0,stressPeak:0,stressDrawdown:0,lastDay:"",overlapSkipped:0,unresolved:0,grossGain:0,grossLoss:0,sumNetSquared:0,topNet:-Infinity});
 function recordException(stage:ExecutionException["stage"], day:string|undefined, bar:Bar|undefined, lastUsableDay:string|null, invalidRisk=false) {
  if(!exceptions)return;
  const reason=invalidRisk?"INVALID_RISK":!day?"DATASET_END":day>=c.expiry?"EXPIRY_BOUNDARY"
   :bar?.day!==day?"MISSING_CONTRACT_BAR":"INVALID_CONTRACT_BAR";
  exceptions.push({group:key,symbol:c.symbol,expiry:c.expiry,signalDay:c.day,
   plannedEntryDay:expected??null,expectedDay:day??null,nextContractBarDay:bar?.day??null,lastUsableDay,stage,reason});
 }
 const blocked=last.get(name+"|"+horizon)??"";
 if(!expected){b.unresolved++;recordException("ENTRY",undefined,g[i+1],null);continue;}
 if(expected<=blocked){b.overlapSkipped++;continue;}
 const expiryCutoff=Date.parse(c.expiry)-(sensitivity?.calendarDays??0)*86400000;
 if(sensitivity&&Date.parse(expected)>=expiryCutoff){sensitivityAudit.expiryEntriesSkipped++;continue;}
 if(sensitivity&&Number(c.record["Volume(Lots)"])<sensitivity.minPriorVolumeLots){sensitivityAudit.liquidityEntriesSkipped++;continue;}
 const n=g[i+1];
 if(!n||n.day!==expected||!valid(n)){b.unresolved++;integrity.missingEntry++;recordException("ENTRY",expected,n,null);continue;}
 const entry=Number(n.record.Open),stop=entry-dir*1.5*avgRange,target=entry+dir*3*avgRange;
 if(avgRange<=0||Math.min(stop,target)<=0){b.unresolved++;integrity.invalidRisk++;recordException("ENTRY",expected,n,null,true);continue;}
 let exit=entry,end=expected,complete=false,previous=c.day;
 for(let j=1;j<=horizon;j++){
 const bar=g[i+j],day=nextSession.get(previous);
 if(!day||!bar||bar.day!==day||!valid(bar)){if(day&&day>=c.expiry)integrity.expiryExit++;else integrity.missingExit++;recordException("EXIT",day,bar,previous);break;}
 end=day;previous=day;
 const o=Number(bar.record.Open),h=Number(bar.record.High),l=Number(bar.record.Low);
 if(dir*(o-stop)<=0){exit=o;complete=true;break;}
 if(dir*(o-target)>=0){exit=target;complete=true;break;}
 if((dir>0?l<=stop:h>=stop)&&(dir>0?h>=target:l<=target))integrity.ambiguousBars++;
 if(dir>0?l<=stop:h>=stop){exit=stop;complete=true;break;}
 if(dir>0?h>=target:l<=target){exit=target;complete=true;break;}
 if(sensitivity&&Date.parse(day)>=expiryCutoff){
   exit=Number(bar.record.Close);complete=true;sensitivityAudit.preExpiryCloses++;break;
 }
 if(j===horizon){exit=Number(bar.record.Close);complete=true;break;}
 }
 if(!complete){b.unresolved++;last.set(name+"|"+horizon,sessions[Math.min(sessions.length-1,sessions.indexOf(expected)+horizon-1)]);continue;}
 last.set(name+"|"+horizon,end);
 if(periodOf(end)!==period){
  if(!sensitivity){integrity.crossPeriod++;continue;}
  sensitivityAudit.crossPeriodAttributed++;
 }
 const units=c.symbol==="NATURALGAS"?1250:250;
 const slippage=sensitivity?.roundTripSlippagePoints??0.4;
 const fees=sensitivity?.roundTripFeesInr??100;
 const net=(dir*(exit-entry)-slippage)*units-fees,stress=net-slippage*units-fees;
 if(observeClose)observeClose({strategy:name,horizon,signalDay:c.day,entryDay:expected,
  symbol:c.symbol,expiry:c.expiry,side:dir>0?1:-1,exitDay:end,netInr:net,stressNetInr:stress,regime,
  trend:mediumReturn>=0.05?"BULLISH":mediumReturn<=-0.05?"BEARISH":"SIDEWAYS",
  season:month>=11||month<=2?"WINTER":"OTHER"});
 b.lastDay=end;b.trades++;b.net+=net;b.peak=Math.max(b.peak,b.net);b.drawdown=Math.max(b.drawdown,b.peak-b.net);
 b.stressNet+=stress;b.stressPeak=Math.max(b.stressPeak,b.stressNet);b.stressDrawdown=Math.max(b.stressDrawdown,b.stressPeak-b.stressNet);
 b.sumNetSquared+=net**2;
 b.topNet=Math.max(b.topNet,net);
 if(net>0){b.wins++;b.grossGain+=net;}else if(net<0){b.losses++;b.grossLoss-=net;}
 }
 }
 return {status:"OK",research_only:true,decision:"NO_TRADE",records:rows.length,contracts:groups.size,audit,integrity,coverage,executionComparison:Object.entries(books).map(([group,{sumNetSquared,topNet,...b}])=>{
   const mean=b.trades?b.net/b.trades:null;
   const variance=b.trades>1?(sumNetSquared-b.net**2/b.trades)/(b.trades-1):null;
   return {group,...b,expectancy:mean,profitFactor:b.grossLoss?b.grossGain/b.grossLoss:null,
     winRate:b.trades?b.wins/b.trades:null,withoutBestTrade:b.trades?b.net-topNet:null,
     expectancyToTradeStdDev:variance&&variance>0&&mean!==null?mean/Math.sqrt(variance):null};
 }),mode,cohort,...(sensitivity?{sensitivity,sensitivityAudit}:{}),assumptions:["Fixed 1/2/3/5/10 session horizons; same original entry rules; global strategies require both lagged sources as in G01","Stop gaps filled at opening price; favorable target gaps capped at target; stop first on ambiguous bars","Same contract throughout; no rollover; unresolved positions excluded from P&L and block subsequent entries for planned horizon; this can bias results",sensitivity?"Completed cross-period trades attributed to entry cohort; drawdown uses closed trades; calendar-day cutoff and archive sessions are exploratory":"Cross-period completed trades excluded and counted; closed-trade drawdown resets per period; integrity counters are strategy-horizon events, not unique trades or days","No margin or verified publication times; continuous roll effects unverified; costs illustrative; 2026 examined"]};
}
