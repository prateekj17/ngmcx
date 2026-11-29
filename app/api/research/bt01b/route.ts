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
 type Bar={day:string;expiry:string;symbol:string;record:Record<string,unknown>};
 const groups=new Map<string,Bar[]>();
 for(const raw of rows){const r=raw as Bar;const key=r.symbol+"|"+r.expiry;const g=groups.get(key)||[];g.push(r);groups.set(key,g);}
 type Stats={trades:number;wins:number;losses:number;net:number;grossGain:number;grossLoss:number;longs:number;shorts:number;skipped:number};
 const stats:Record<string,Stats>={};
 const filtered:Record<string,Stats>={};
 const valid=(r:Bar)=>{const a=r.record;const o=Number(a.Open),h=Number(a.High),l=Number(a.Low),c=Number(a.Close);return r.day<r.expiry&&a.execution_flag==="UNVERIFIED_EXECUTION"&&[a.Open,a.High,a.Low,a.Close].every(x=>typeof x==="number"&&Number.isFinite(x)&&x>0)&&l<=Math.min(o,c)&&h>=Math.max(o,c)&&Number(a["Volume(Lots)"])>0;};
 for(const g of groups.values()){
 for(let i=20;i<g.length-1;i++){
 const c=g[i],n=g[i+1],p=g.slice(i-20,i);
 const period=n.day<"2025-01-01"?"development":n.day<"2026-01-01"?"validation":"examined_2026";
 const key=c.symbol+"|"+period;
 const s=stats[key]??(stats[key]={trades:0,wins:0,losses:0,net:0,grossGain:0,grossLoss:0,longs:0,shorts:0,skipped:0});
 if(![...p,c,n].every(valid)){s.skipped++;continue;}
 const close=Number(c.record.Close);
 const dir=close>Math.max(...p.map(r=>Number(r.record.High)))?1:close<Math.min(...p.map(r=>Number(r.record.Low)))?-1:0;
 if(!dir)continue;
 const range=p.reduce((a,r)=>a+Number(r.record.High)-Number(r.record.Low),0)/20;
 const entry=Number(n.record.Open),stop=entry-dir*1.5*range,target=entry+dir*3*range;
 if(range<=0||Math.min(stop,target)<=0){s.skipped++;continue;}
 const hitStop=dir>0?Number(n.record.Low)<=stop:Number(n.record.High)>=stop;
 const hitTarget=dir>0?Number(n.record.High)>=target:Number(n.record.Low)<=target;
 const exit=hitStop?stop:hitTarget?target:Number(n.record.Close);
 const units=c.symbol==="NATURALGAS"?1250:250;
 const net=(dir*(exit-entry)-0.4)*units-100;
 const add=(v:Stats)=>{v.trades++;v.net+=net;if(dir>0)v.longs++;else v.shorts++;if(net>0){v.wins++;v.grossGain+=net;}else if(net<0){v.losses++;v.grossLoss-=net;}};
 add(s);
 const f=filtered[key]??(filtered[key]={trades:0,wins:0,losses:0,net:0,grossGain:0,grossLoss:0,longs:0,shorts:0,skipped:0});
 const priorMA=p.reduce((a,r)=>a+Number(r.record.Close),0)/20;
 const currentMA=priorMA+(close-Number(p[0].record.Close))/20;
 if(dir*(close-currentMA)>0&&dir*(currentMA-priorMA)>0)add(f);else f.skipped++;
 }
 }
 return reply({status:"OK",research_only:true,decision:"NO_TRADE",records:rows.length,contracts:groups.size,results:Object.entries(stats).map(([group,s])=>({group,...s,expectancy:s.trades?s.net/s.trades:null,profitFactor:s.grossLoss?s.grossGain/s.grossLoss:null})),filteredResults:Object.entries(filtered).map(([group,s])=>({group,...s,expectancy:s.trades?s.net/s.trades:null,profitFactor:s.grossLoss?s.grossGain/s.grossLoss:null})),filter:"Close relative to current SMA20 and one-session SMA20 slope aligned with breakout direction",assumptions:["Fixed 20-session breakout baseline; next recorded session open; same-session exit; stop-first if both touched","Illustrative 0.2 price slippage per side and INR 50 fees per side; assumed lot units 1250/250","Independent one-lot contract opportunities, not a portfolio; overlapping contracts may duplicate exposure","Calendar gaps, publication times, fills, actual fees and margin unverified; next-session quality filter is retrospective; 2026 is examined, not untouched holdout"]});
 }catch{return reply({status:"BACKTEST_FAILED"},503);}
}
