"use client";

import {useState} from "react";
import useMarketArchive from "@/components/useMarketArchive";
import {alignContracts,curveOn} from "@/lib/terminal-market";

export default function Markets(){
 const {archive,connection}=useMarketArchive();
 const [symbol,setSymbol]=useState("NATURALGAS");
 const [pair,setPair]=useState("");
 const [selectedDay,setSelectedDay]=useState("");
 const contracts=archive.contracts.filter(c=>c.symbol===symbol).sort((a,b)=>a.expiry.localeCompare(b.expiry));
 const dates=[...new Set(contracts.flatMap(c=>c.bars.map(b=>b[0])))].sort().reverse();
 const day=dates.includes(selectedDay)?selectedDay:dates[0];
 const curve=day?curveOn(contracts,symbol,day):[];
 const pairs=contracts.flatMap((near,i)=>contracts.slice(i+1).map(far=>({id:`${near.expiry}|${far.expiry}`,near,far})));
 const selected=pairs.find(p=>p.id===pair)??pairs[0];
 const spread=selected?alignContracts(selected.near,selected.far).slice(-20).reverse():[];
 const min=Math.min(...curve.map(p=>p.close)),max=Math.max(...curve.map(p=>p.close));
 const points=curve.map((p,i)=>({x:55+i*490/Math.max(1,curve.length-1),y:150-(p.close-min)*110/Math.max(1,max-min),...p}));
 return <main className="ft-module">
   <h1>Markets & Contracts</h1>
   <p className="ft-muted">{archive.origin==="DATABASE"?"Authorized database archive":"Packaged snapshot fallback"} · Through {archive.through} · Database {connection.replaceAll("_"," ").toLowerCase()}</p>
   <p className="ft-muted">Latest archive ingestion: {archive.ingestedAt??"Unavailable for packaged snapshot"}. Historical observations only.</p>
   <div className="ft-selectors">
    <label>Product<select value={symbol} onChange={e=>{setSymbol(e.target.value);setPair("");setSelectedDay("");}}><option value="NATURALGAS">Natural Gas</option><option value="NATGASMINI">Natural Gas Mini</option></select></label>
    <label>Observation date<select value={day??""} onChange={e=>setSelectedDay(e.target.value)}>{dates.map(date=><option key={date}>{date}</option>)}</select></label>
   </div>
   <section className="ft-panel">
    <h2>Futures curve</h2><p className="ft-muted">Same-session closes in INR/MMBtu. Missing contracts are omitted.</p>
    {points.length>=2?<svg className="ft-curve" viewBox="0 0 600 188" role="img" aria-label={`Archived futures curve on ${day}`}>
      <line x1="30" x2="570" y1="150" y2="150" stroke="#3b4c62"/>
      <polyline fill="none" stroke="#E9B85E" strokeWidth="2" points={points.map(p=>`${p.x},${p.y}`).join(" ")}/>
      {points.map(p=><g key={p.expiry}><circle cx={p.x} cy={p.y} r="4" fill="#36CBA1"/><text x={p.x} y={p.y-9} fill="#eef3fa" textAnchor="middle" fontSize="12">{p.close.toFixed(2)}</text><text x={p.x} y="174" fill="#a1b2c8" textAnchor="middle" fontSize="11">{p.expiry.slice(2)}</text></g>)}
    </svg>:<p className="ft-muted">Two or more closes on one session are required for a curve.</p>}
    <div className="ft-table-wrap"><table><thead><tr><th>Expiry</th><th>Close</th><th>Observed volume (lots)</th></tr></thead><tbody>{curve.map(p=><tr key={p.expiry}><th scope="row">{p.expiry}</th><td>{p.close.toFixed(2)}</td><td>{p.volume.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div>
   </section>
   <section className="ft-panel">
    <h2>Calendar spread</h2><p className="ft-muted">Far close minus near close in INR/MMBtu. Volumes are observed lots. Matched sessions only.</p>
    <div className="ft-selectors"><label>Expiry pair<select value={selected?.id??""} onChange={e=>setPair(e.target.value)}>{pairs.map(p=><option key={p.id} value={p.id}>{p.near.expiry} to {p.far.expiry}</option>)}</select></label></div>
    {spread.length?<div className="ft-table-wrap"><table><thead><tr><th>Observation date</th><th>Near close</th><th>Far close</th><th>Spread</th><th>Near lots</th><th>Far lots</th></tr></thead><tbody>{spread.map(p=><tr key={p.day}><th scope="row">{p.day}</th><td>{p.near.toFixed(2)}</td><td>{p.far.toFixed(2)}</td><td>{p.spread.toFixed(2)}</td><td>{p.nearLots}</td><td>{p.farLots}</td></tr>)}</tbody></table></div>:<p className="ft-muted">No matching historical sessions for this pair.</p>}
   </section>
 </main>;
}
