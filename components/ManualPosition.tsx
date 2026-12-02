"use client";
import {useState,type FormEvent} from "react";
import {manualPosition} from "@/lib/manual-position";

export default function ManualPosition(){
  const [result,setResult]=useState<ReturnType<typeof manualPosition>|undefined>();
  function calculate(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const value=(key:string)=>{const input=form.get(key);return typeof input==="string"&&input.trim()?Number(input):NaN;};
    setResult(manualPosition({
      side:form.get("side")==="SHORT"?"SHORT":"LONG",product:form.get("product")==="MINI"?"MINI":"STANDARD",
      lots:value("lots"),entry:value("entry"),mark:value("mark"),stressMark:value("stressMark"),
      slippage:value("slippage"),fees:value("fees"),
    }));
  }
  const money=(value:number|null)=>value===null?"Unavailable":new Intl.NumberFormat("en-IN",{style:"currency",currency:"INR"}).format(value);
  return <section className="ft-panel"><h2>Manual position exposure</h2>
    <p>Enter existing or hypothetical lots. Marks and stress prices are manual. Fees are total modeled charges. No sizing is calculated.</p>
    <form onSubmit={calculate} onChange={()=>setResult(undefined)}>
      <div className="ft-selectors">
        <label>Direction<select name="side"><option>LONG</option><option>SHORT</option></select></label>
        <label>Contract product<select name="product"><option value="STANDARD">Standard</option><option value="MINI">Mini</option></select></label>
        {([["lots","Entered lots"],["entry","Entry price"],["mark","Manual mark"],["stressMark","Hypothetical stressed mark"],
          ["slippage","Stress slippage per unit"],["fees","Stress fees (₹)"]] as const).map(([key,label])=>
          <label key={key}>{label}<input name={key} type="number" step={key==="lots"?1:"any"} min={0} required={key==="lots"||key==="entry"}/></label>)}
      </div>
      <button className="btn" type="submit">Calculate manual exposure</button>
    </form>
    {result===null&&<p role="status">Position inputs are unavailable or invalid.</p>}
    {result&&<dl aria-live="polite">
      <dt>Signed entry notional</dt><dd>{money(result.signedEntryNotional)}</dd>
      <dt>Gross mark-to-market P&amp;L</dt><dd>{money(result.grossMarkPnl)}</dd>
      <dt>Hypothetical stress loss</dt><dd>{money(result.stressLoss)}</dd>
    </dl>}
  </section>;
}
