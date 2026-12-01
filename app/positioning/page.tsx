"use client";
import {useEffect,useState} from "react";

type Positioning={status:string;latest?:string;last_capture?:string;managed_money_net?:string;producer_net?:string;weekly_net_change?:number|null};

export default function PositioningPage(){
 const [data,setData]=useState<Positioning|null>(null);
 useEffect(()=>{
  const ctl=new AbortController();
  fetch("/api/vault/cot",{signal:ctl.signal,cache:"no-store"}).then(response=>response.json()).then(setData)
   .catch(()=>{if(!ctl.signal.aborted)setData({status:"UNAVAILABLE"});});
  return ()=>ctl.abort();
 },[]);
 const metrics=[["Managed money net (lots)",data?.managed_money_net],["Producer net (lots)",data?.producer_net],["Weekly managed money change (lots)",data?.weekly_net_change]];
 return <main className="ft-module"><h1>CFTC Positioning</h1><section className="ft-panel">
  <h2>Positioning archive</h2>
  {!data?<p role="status">Checking published archive…</p>:data.status!=="OK"?<p role="status">Positioning unavailable · {data.status.toLowerCase().replaceAll("_"," ")}</p>:<>
   <p>Observation date: {data.latest??"Unavailable"}</p>
   <p>Latest capture: {data.last_capture??"Unavailable"}</p>
   <dl>{metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value??"Unavailable"}</dd></div>)}</dl>
  </>}
  <p className="ft-muted">Position dates and capture times are distinct. The release vintage remains unverified.</p>
 </section></main>;
}
