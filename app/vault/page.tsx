"use client";
import {useEffect,useState} from "react";
type Row={series?:string;records:number;earliest?:string;latest?:string;last_capture?:string;unique_periods?:number;publication_times?:number};
type Source={name:string;status:string;rows:Row[]};
type Summary={status:string;checked_at:string;sources:Source[]};
const thresholds:Record<string,number>={"EIA storage captures":36,"NOAA weather captures":12,"Global captures":36,"Fundamental captures":36,"CFTC captures":36};
const panel={border:"1px solid #334155",borderRadius:14,padding:20,background:"#111c2e"};
function freshness(value:string|undefined,reference:string,limit:number){
 const age=(Date.parse(reference)-Date.parse(value||""))/3600000;
 if(!Number.isFinite(age)||age<0)return {label:"Unknown capture age",color:"#fbbf24"};
 return {label:age.toFixed(1)+"h since capture · "+(age>limit?"OVERDUE":"RECENT"),color:age>limit?"#fbbf24":"#86efac"};
}
function ist(value?:string){const d=new Date(value||"");return Number.isFinite(d.getTime())?d.toLocaleString("en-IN",{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"medium"})+" IST":"Unknown";}
export default function Vault(){
 const [data,setData]=useState<Summary|null>(null);
 const [error,setError]=useState(false);
 useEffect(()=>{let active=true,busy=false;const controller=new AbortController();
 async function load(){if(busy)return;busy=true;try{
 const r=await fetch("/api/vault/summary",{cache:"no-store",signal:controller.signal});
 const d=await r.json();if(!r.ok||!Array.isArray(d.sources))throw Error("Unavailable");
 if(active){setData(d);setError(false);}
 }catch{if(active)setError(true);}finally{busy=false;}}
 void load();const timer=setInterval(load,60000);return()=>{active=false;controller.abort();clearInterval(timer);};},[]);
 const sources=data?.sources||[];
 const history=sources.filter(s=>!(s.name in thresholds)&&s.name!=="NOAA documented gaps");
 const captures=sources.filter(s=>s.name in thresholds);
 const total=history.reduce((n,s)=>n+s.rows.reduce((m,r)=>m+Number(r.records),0),0);
 const captureTotal=captures.reduce((n,s)=>n+s.rows.reduce((m,r)=>m+Number(r.records),0),0);
 const incomplete=history.some(s=>s.status!=="OK"||!s.rows.length||s.rows.some(r=>Number(r.records)===0));
 const recent=captures.filter(s=>s.status==="OK"&&s.rows.length>0&&s.rows.every(r=>Number(r.records)>0&&freshness(r.last_capture,data?.checked_at||"",thresholds[s.name]).color==="#86efac")).length;
 function section(s:Source){return <section key={s.name} style={panel}>
 <h3 style={{fontSize:19,fontWeight:700,marginBottom:8}}>{s.name}</h3>
 <p style={{color:s.status==="OK"&&s.rows.some(r=>Number(r.records)>0)?"#86efac":"#fbbf24"}}>{s.status==="OK"?(s.rows.some(r=>Number(r.records)>0)?"QUERY OK":s.name==="NOAA documented gaps"?"NO DOCUMENTED GAPS":"NO RECORDS"):"QUERY UNAVAILABLE"}</p>
 {s.rows.map((r,i)=><div key={i} style={{borderTop:"1px solid #334155",padding:"12px 0"}}>
 <div style={{display:"flex",justifyContent:"space-between",gap:12}}><strong>{r.series||"Records"}</strong><strong>{Number(r.records).toLocaleString("en-IN")}</strong></div>
 {r.earliest&&<p>From: {r.earliest}</p>}{r.latest&&<p>{(s.name==="NOAA weather captures"||s.name==="NOAA history")?"Latest forecast target":"Latest observation"}: {r.latest}</p>}
 {r.unique_periods!==undefined&&<p>Unique periods: {r.unique_periods}</p>}
 {r.publication_times!==undefined&&<p>{s.name==="NOAA history"?"Recorded availability times":"Recorded publication times"}: {r.publication_times}</p>}
 {s.name in thresholds&&<><p>Last capture: {ist(r.last_capture)}</p><p style={{color:freshness(r.last_capture,data?.checked_at||"",thresholds[s.name]).color}}>{freshness(r.last_capture,data?.checked_at||"",thresholds[s.name]).label}</p></>}
 </div>)}</section>;}
 return <main style={{maxWidth:1250,margin:"auto",padding:24,color:"#e2e8f0",background:"#0b1220",minHeight:"100vh"}}>
 <a href="/" style={{color:"#93c5fd"}}>← Dashboard</a>
 <p style={{color:"#94a3b8",letterSpacing:3,marginTop:24}}>FALCON / SENTINEL</p>
 <h1 style={{fontSize:32,fontWeight:800}}>DATA VAULT 2.2</h1>
 <p>Database inventory and collection health · Refresh every 60 seconds</p>
 <p>Last successful dashboard response: {data?ist(data.checked_at):"Waiting"}</p>
 {error&&<p role="alert" style={{color:"#fbbf24"}}>Refresh failed. Any displayed results are from the previous successful response.</p>}
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))",gap:12,margin:"24px 0"}}>
 <div style={panel}><p>Historical table records</p><strong style={{fontSize:32}}>{data?total.toLocaleString("en-IN"):"—"}</strong><p>{incomplete?"Partial inventory — missing or empty sources.":"Excludes ongoing captures; may overlap."}</p></div>
 <div style={panel}><p>Ongoing capture records</p><strong style={{fontSize:32}}>{data?captureTotal.toLocaleString("en-IN"):"—"}</strong><p>Repeated observations included; unavailable sources excluded.</p></div><div style={panel}><p>Recent capture groups</p><strong style={{fontSize:32}}>{data?recent+"/5":"—"}</strong><p>Not scheduler verification.</p></div>
 <div style={panel}><p>Database response</p><strong style={{fontSize:24}}>{error?"STALE DISPLAY":data?.status||"CHECKING"}</strong></div>
 <div style={panel}><p>Trading qualification</p><strong style={{fontSize:24,color:"#fbbf24"}}>RESEARCH ONLY</strong></div></div>
 <h2 style={{fontSize:24,margin:"20px 0"}}>Historical inventory</h2>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",alignItems:"start",gap:12}}>{history.map(section)}</div>
 <h2 style={{fontSize:24,margin:"20px 0"}}>Collection health</h2>
 <p>Provisional capture thresholds: 12 hours for weather, 36 hours for daily capture jobs. Recent retrieval does not establish fresh source data.</p>
 <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(280px,1fr))",alignItems:"start",gap:12,marginTop:12}}>{captures.map(section)}</div>
 <h2 style={{fontSize:24,margin:"20px 0"}}>Research limitations</h2>
 {sources.filter(s=>s.name==="NOAA documented gaps").map(section)}
 <div style={{...panel,marginTop:12}}><p>NOAA historical forecast dates describe targets, not verified publication times. Documented gaps are not a complete calendar audit.</p><p>Individual NYMEX expiry history after April 2024 remains incomplete. Continuous futures are not a substitute for the futures curve.</p><p>Historical publication times, rollover methodology, market-calendar completeness and automated MCX/NYMEX collection require verification.</p><p>No validated trading edge. No live trade authorization.</p></div>
 </main>;
}
