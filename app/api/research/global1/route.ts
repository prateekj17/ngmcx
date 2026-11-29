import {NextResponse} from "next/server";
import {getDb} from "@/lib/db";
export const dynamic="force-dynamic";
export const maxDuration=60;
export async function GET(req:Request){
 const secret=process.env.REFRESH_SECRET;
 const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
 if(!secret||req.headers.get("authorization")!=="Bearer "+secret)return reply({status:"UNAUTHORIZED"},401);
 try{
 const sql=getDb();
 const rows=await sql`SELECT symbol,expiry::text AS expiry,day::text AS day,record FROM falcon_mcx_history ORDER BY symbol,expiry,day`;
 const globalRows=await sql`SELECT observation_day::text AS day,to_jsonb(t) AS record FROM falcon_nymex_continuous_history t ORDER BY observation_day`;
 const fxRows=await sql`SELECT observation_day::text AS day,t.record AS record FROM falcon_global_storage_history t WHERE series='DEXINUS' ORDER BY observation_day`;
 const parse=(rs:Record<string,unknown>[],keys:string[])=>rs.map(r=>{const a=r.record as Record<string,unknown>;const k=keys.find(k=>a[k]!=null);return {day:String(r.day),value:k?Number(a[k]):NaN};}).filter(r=>Number.isFinite(r.value)&&r.value>0);
 const us=parse(globalRows,["close","price","settlement","value"]);
 const fx=parse(fxRows,["value","price","DEXINUS","rate","close"]);
 if(us.length!==globalRows.length||fx.length!==fxRows.length||!us.length||!fx.length||new Set(us.map(r=>r.day)).size!==us.length||new Set(fx.map(r=>r.day)).size!==fx.length)return reply({status:"GLOBAL_SCHEMA_OR_DATA_CHECK",usRows:globalRows.length,fxRows:fxRows.length,usValid:us.length,fxValid:fx.length,usFields:Object.keys(globalRows[0]?.record??{}),fxFields:Object.keys(fxRows[0]?.record??{})},422);
 const lag=(a:typeof us,day:string)=>{const b=a.filter(r=>r.day<day).slice(-2);return b.length===2&&(Date.parse(day)-Date.parse(b[1].day))/86400000<=4&&(Date.parse(b[1].day)-Date.parse(b[0].day))/86400000<=4?b:null;};
 const coverage={usable:0,missing:0};
 type Bar={day:string;expiry:string;symbol:string;record:Record<string,unknown>};
 const groups=new Map<string,Bar[]>();
 for(const raw of rows){const r=raw as Bar;const key=r.symbol+"|"+r.expiry;const g=groups.get(key)||[];g.push(r);groups.set(key,g);}
 type Stats={trades:number;wins:number;losses:number;net:number;grossGain:number;grossLoss:number;longs:number;shorts:number;skipped:number};
 const stats:Record<string,Stats>={};
 const candidates: {day:string;signalDay:string;expiry:string;symbol:string;volume:number;oi:number;net:number;name:string;bucket:string;units:number}[]=[];
 const names=["global_momentum","global_fx_momentum","global_divergence","global_pullback"];
 const valid=(r:Bar)=>{const a=r.record;const o=Number(a.Open),h=Number(a.High),l=Number(a.Low),c=Number(a.Close);return r.day<r.expiry&&a.execution_flag==="UNVERIFIED_EXECUTION"&&[a.Open,a.High,a.Low,a.Close].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0)&&l<=Math.min(o,c)&&h>=Math.max(o,c)&&Number(a["Volume(Lots)"])>0;};
 const universe=new Map<string,Bar>();
 const rank=(a:Bar)=>Number(a.record["Volume(Lots)"])*(a.symbol==="NATURALGAS"?1250:250);
 const oiRank=(a:Bar)=>Number(a.record["Open Interest(Lots)"])*(a.symbol==="NATURALGAS"?1250:250);
 const sessions=[...new Set([...groups.values()].flat().map(a=>a.day))].sort();
 const nextSession=new Map(sessions.slice(0,-1).map((d,i)=>[d,sessions[i+1]]));
 for(const g of groups.values())for(const a of g){
 if(!valid(a)||!Number.isFinite(rank(a))||!Number.isFinite(oiRank(a))||oiRank(a)<=0)continue;
 const b=universe.get(a.day);
 if(!b||rank(a)>rank(b)||(rank(a)===rank(b)&&oiRank(a)>oiRank(b)))universe.set(a.day,a);
 }
 const audit={selectedDays:universe.size,insufficientHistory:0,invalidHistory:0,missingExecutionSignals:0,invalidExecutionSignals:0,pendingSignals:0};
 for(const a of universe.values()){const g=groups.get(a.symbol+"|"+a.expiry)!;if(g.indexOf(a)<20)audit.insufficientHistory++;}
 for(const g of groups.values()){
 for(let i=20;i<g.length;i++){
 const c=g[i],n=g[i+1],p=g.slice(i-20,i);
 if(universe.get(c.day)!==c)continue;
 const expected=nextSession.get(c.day);
 const executionDay=expected??c.day;
 const period=executionDay<"2025-01-01"?"development":executionDay<"2026-01-01"?"validation":"examined_2026";
 const bucket=c.symbol+"|"+period;
 const get=(name:string)=>stats[name+"|"+bucket]??(stats[name+"|"+bucket]={trades:0,wins:0,losses:0,net:0,grossGain:0,grossLoss:0,longs:0,shorts:0,skipped:0});
 for(const name of names)get(name);
 if(![...p,c].every(valid)){audit.invalidHistory++;for(const name of names)get(name).skipped++;continue;}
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
 if(!u||!f){coverage.missing++;continue;}coverage.usable++;
 const ur=u[1].value/u[0].value-1;
 const fr=f[1].value/f[0].value-1;
 const adjusted=(1+ur)*(1+fr)-1;
 const local=close/closes[19]-1;
 const direction=Math.abs(ur)>=0.02?Math.sign(ur):0;
 const signals:Record<string,number>={
 global_momentum:direction,
 global_fx_momentum:Math.abs(adjusted)>=0.02?Math.sign(adjusted):0,
 global_divergence:direction&&direction*local<0?direction:0,
 global_pullback:direction&&direction*efficiency>=0.35&&direction*local<0&&direction*(close-mean)>0?direction:0
 };
 for(const name of names){
 const s=get(name),dir=signals[name];
 if(!dir)continue;
 if(!expected){audit.pendingSignals++;continue;}
 if(!n||n.day!==expected){audit.missingExecutionSignals++;continue;}
 if(!valid(n)){audit.invalidExecutionSignals++;continue;}
 const range=p.reduce((a,r)=>a+Number(r.record.High)-Number(r.record.Low),0)/20;
 const entry=Number(n.record.Open),stop=entry-dir*1.5*range,target=entry+dir*3*range;
 if(range<=0||Math.min(stop,target)<=0){s.skipped++;continue;}
 const hitStop=dir>0?Number(n.record.Low)<=stop:Number(n.record.High)>=stop;
 const hitTarget=dir>0?Number(n.record.High)>=target:Number(n.record.Low)<=target;
 const exit=hitStop?stop:hitTarget?target:Number(n.record.Close);
 const units=c.symbol==="NATURALGAS"?1250:250;
 const net=(dir*(exit-entry)-0.4)*units-100;
 candidates.push({day:n.day,signalDay:c.day,expiry:c.expiry,symbol:c.symbol,volume:Number(c.record["Volume(Lots)"]),oi:Number(c.record["Open Interest(Lots)"]),net,name,bucket,units});
 s.trades++;s.net+=net;if(dir>0)s.longs++;else s.shorts++;
 if(net>0){s.wins++;s.grossGain+=net;}else if(net<0){s.losses++;s.grossLoss-=net;}
 }
 }
 }
 const selected=new Map<string,typeof candidates[number]>();
 for(const a of candidates){if(!Number.isFinite(a.oi)||a.oi<=0)continue;const k=a.name+"|"+a.signalDay;const b=selected.get(k);if(!b||a.volume*a.units>b.volume*b.units||(a.volume*a.units===b.volume*b.units&&a.oi*a.units>b.oi*b.units))selected.set(k,a);}
 const books:Record<string,{trades:number;net:number;peak:number;drawdown:number;stressNet:number;lastDay:string;overlapSkipped:number}>={};
 for(const a of [...selected.values()].sort((a,b)=>a.day.localeCompare(b.day)||a.signalDay.localeCompare(b.signalDay))){const period=a.day<"2025-01-01"?"development":a.day<"2026-01-01"?"validation":"examined_2026";const k=a.name+"|"+period;const b=books[k]??(books[k]={trades:0,net:0,peak:0,drawdown:0,stressNet:0,lastDay:"",overlapSkipped:0});if(a.day<=b.lastDay){b.overlapSkipped++;continue;}b.lastDay=a.day;b.trades++;b.net+=a.net;b.peak=Math.max(b.peak,b.net);b.drawdown=Math.max(b.drawdown,b.peak-b.net);b.stressNet+=a.net-0.4*a.units-100;}
 return reply({status:"OK",audit,coverage,executionComparison:Object.entries(books).map(([group,b])=>({group,...b})),executionLimitations:["Selects highest volume in underlying units among valid signal-day rows with positive OI before strategy evaluation; no fallback after selection","Same selected contract for all strategies each signal day; next observed market-wide date required; official calendar and publication times unverified","Closed-trade drawdown in INR, reset each period; no intraday drawdown or margin simulation","Stress scenario doubles assumed slippage and fees"],research_only:true,decision:"NO_TRADE",records:rows.length,contracts:groups.size,results:Object.entries(stats).map(([group,s])=>({group,...s,expectancy:s.trades?s.net/s.trades:null,profitFactor:s.grossLoss?s.grossGain/s.grossLoss:null})),rules:{global_momentum:"Lagged US continuous close return absolute >=2%",global_fx_momentum:"Lagged US return multiplied by independently lagged FX return, absolute >=2%",global_divergence:"US move >=2% opposed by MCX signal-day return",global_pullback:"Global direction agrees with prior local efficiency; local countertrend move remains on trend side of mean"},assumptions:["Fixed exploratory hypotheses, no parameter search; four fixed global hypotheses; prior-date observations only; independently lagged FX and US intervals may differ; continuous contract roll effects and original publication availability unverified; next recorded session open; same-session exit; stop-first if both touched","Illustrative 0.2 price slippage per side and INR 50 fees per side; assumed lot units 1250/250","One selected contract per day; separate strategy books, not a combined portfolio","Calendar gaps, publication times, fills, actual fees and margin unverified; invalid execution records are counted separately; fill feasibility remains unverified; 2026 is examined, not untouched holdout"]});
 }catch{return reply({status:"BACKTEST_FAILED"},503);}
}
