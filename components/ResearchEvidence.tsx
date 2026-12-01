"use client";
import {useState} from "react";
import {NO_TRADE} from "@/lib/research-decision";

export default function ResearchEvidence({csv}:{csv:string}){
 const [sample,setSample]=useState("RECONCILED_FIXED");
 const [side,setSide]=useState("COMBINED");
 const [product,setProduct]=useState("MIXED");
 const [period,setPeriod]=useState("examined_2026");
 const [horizon,setHorizon]=useState("5");
 const [stressed,setStressed]=useState(false);
 const rows=csv.trim().split(/\r?\n/).slice(1).map(line=>line.split(","));
 const matching=rows.filter(row=>row[0]===sample&&row[1]===product&&row[2]===side&&row[4]===horizon&&row[5]===period&&row[6]==="PORTFOLIO");
 const options=(values:string[])=>values.map(value=><option key={value} value={value}>{value.replaceAll("_"," ").toLowerCase()}</option>);
 const display=(x:string)=>x===""||!Number.isFinite(Number(x))?"—":Number(x).toLocaleString("en-IN",{maximumFractionDigits:2});
 return <section className="ft-panel">
   <h2>Committed strategy performance</h2>
   <p className="ft-muted">Examined historical cohorts. Closed-trade drawdown and modeled execution costs. {NO_TRADE}</p>
   <div className="ft-selectors">
    <label>Sample<select value={sample} onChange={e=>setSample(e.target.value)}>{options([...new Set(rows.map(r=>r[0]))])}</select></label>
    <label>Product<select value={product} onChange={e=>setProduct(e.target.value)}>{options(["MIXED","NATURALGAS","NATGASMINI"])}</select></label>
    <label>Portfolio<select value={side} onChange={e=>setSide(e.target.value)}>{options(["COMBINED","LONG","SHORT"])}</select></label>
    <label>Cohort<select value={period} onChange={e=>setPeriod(e.target.value)}>{options(["development","validation","examined_2026"])}</select></label>
    <label>Sessions<select value={horizon} onChange={e=>setHorizon(e.target.value)}>{options(["1","2","3","5","10"])}</select></label>
    <label>Cost case<select value={stressed?"stressed":"base"} onChange={e=>setStressed(e.target.value==="stressed")}>{options(["base","stressed"])}</select></label>
   </div>
   {matching.length?<div className="ft-table-wrap"><table><thead><tr><th>Strategy</th><th>Trades</th><th>Win rate</th><th>Expectancy ₹</th><th>Profit factor</th><th>Net P&amp;L ₹</th><th>Drawdown ₹</th></tr></thead>
    <tbody>{matching.map(row=>{
     const i=stressed?13:7;
     return <tr key={row[3]}><th scope="row">{row[3].replaceAll("_"," ")}</th><td>{display(row[i])}</td><td>{row[i+1]?display(String(Number(row[i+1])*100))+"%":"—"}</td>{row.slice(i+2,i+6).map((value,j)=><td key={j}>{display(value)}</td>)}</tr>;
    })}</tbody>
   </table></div>:<p className="ft-muted" role="status">No committed evidence matches this filter combination.</p>}
   <p className="ft-muted"><strong>Qualification blockers:</strong> Independent forward evidence, verified execution prices and dated margin records.</p>
 </section>;
}
