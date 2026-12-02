"use client";

import {useState,type FormEvent} from "react";
import {NO_TRADE} from "@/lib/research-decision";
import {riskGate,type RiskInput} from "@/lib/risk-gate";
import ManualPosition from "@/components/ManualPosition";

const fields=[
 ["equity","Research capital (₹)"],["availableMargin","Available margin (₹)"],["dailyLoss","Daily loss (₹)"],["openRisk","Open risk (₹)"],
 ["entry","Scenario entry"],["stop","Scenario stop"],["target","Scenario target"],["feePerLotSide","Fee per side per lot (₹)"],
 ["slippage","Slippage per side (₹/MMBtu)"],["marginFraction","Margin fraction (0–1)"],["priorVolume","Prior volume (lots)"],["priorOI","Prior open interest (lots)"],
 ["minVolume","Minimum prior volume"],["minOI","Minimum open interest"],["maxParticipation","Maximum participation (0–1)"],["maxLots","Maximum lots"],
] as const satisfies readonly [keyof RiskInput,string][];

export default function RiskManager(){
 const [result,setResult]=useState<ReturnType<typeof riskGate>|null>(null);
 function calculate(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=new FormData(event.currentTarget);
  const numeric=Object.fromEntries(fields.map(([key])=>{
   const value=form.get(key);
   return [key,typeof value==="string"&&value.trim()?Number(value):NaN];
  })) as Pick<RiskInput,typeof fields[number][0]>;
  setResult(riskGate({...numeric,lotUnits:Number(form.get("lotUnits")),fresh:form.get("fresh")==="on",researchOnly:true,validated:false}));
 }
 return <main className="ft-module"><h1>Risk &amp; Position Manager</h1>
 <p className="ft-muted">The research gate requires verified execution evidence before it can return a hypothetical limit. This form does not collect execution evidence.</p>
 <p role="status"><strong>{NO_TRADE}</strong></p>
 <section className="ft-panel"><h2>Research risk assessment</h2>
 <form onSubmit={calculate} onChange={()=>setResult(null)}>
  <div className="ft-selectors">
   <label>Product<select name="lotUnits"><option value="1250">Natural Gas · 1,250 MMBtu</option><option value="250">Natural Gas Mini · 250 MMBtu</option></select></label>
   {fields.map(([key,label])=><label key={key}>{label}<input required name={key} type="number" step="any" min="0"/></label>)}
  </div>
  <p><label><input type="checkbox" name="fresh"/> Scenario inputs have been checked for freshness</label></p>
  <button className="btn" type="submit">Evaluate scenario</button>
 </form>
 {result&&<p role="status">{result.allowed?`Research limit: ${result.lots} lots · modeled risk ₹${result.riskPerLot.toFixed(2)} per lot`:`Blocked · ${result.reason.replaceAll("_"," ").toLowerCase()}`}. {NO_TRADE}</p>}
 </section><ManualPosition/></main>;
}
