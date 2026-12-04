"use client";
import {createContext,useContext,useState,type ReactNode} from "react";

type Product="NATURALGAS"|"NATGASMINI";
type Selection={product:Product;expiry:string|null};
const Context=createContext<{selection:Selection;select:(selection:Selection)=>void}|null>(null);

export function ResearchContractProvider({children}:{children:ReactNode}){
  const [selection,select]=useState<Selection>({product:"NATURALGAS",expiry:null});
  return <Context.Provider value={{selection,select}}>{children}</Context.Provider>;
}

export function useResearchContract(){
  const context=useContext(Context);
  if(!context)throw Error("Missing research contract provider");
  return context;
}

export function ResearchContractSelector({expiries,onChange}:{expiries:string[];onChange?:()=>void}){
  const {selection,select}=useResearchContract();
  return <div className="mi-controls ft-selectors">
    <label>Product <select aria-label="Product" value={selection.product} onChange={e=>{
      select({product:e.target.value==="NATGASMINI"?"NATGASMINI":"NATURALGAS",expiry:null});
      onChange?.();
    }}><option value="NATURALGAS">Natural Gas</option><option value="NATGASMINI">Natural Gas Mini</option></select></label>
    <label>Contract expiry <select aria-label="Contract expiry" value={selection.expiry??""} onChange={e=>{
      select({...selection,expiry:e.target.value||null});
      onChange?.();
    }}>
      <option value="">Select expiry</option>
      {selection.expiry&&!expiries.includes(selection.expiry)&&<option value={selection.expiry}>{selection.expiry} · unavailable</option>}
      {expiries.map(expiry=><option key={expiry}>{expiry}</option>)}
    </select></label>
  </div>;
}
