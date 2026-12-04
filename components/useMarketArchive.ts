"use client";

import {useEffect,useState} from "react";
import snapshot from "@/lib/terminal-snapshot.json";
import {validBar,validDate,validSymbol,type MarketArchive} from "@/lib/terminal-market";

const fallback:MarketArchive={...snapshot,contracts:snapshot.contracts as MarketArchive["contracts"],origin:"SNAPSHOT",ingestedAt:null};

export default function useMarketArchive(enabled=true){
  const [archive,setArchive]=useState(fallback);
  const [connection,setConnection]=useState("CHECKING");
  useEffect(()=>{
    if(!enabled)return;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort(),10_000);
    let disposed=false;
    fetch("/api/terminal/contracts",{signal:controller.signal,cache:"no-store"}).then(async response=>{
      const value=await response.json();
      if(disposed)return;
      if(!response.ok){setConnection(value.status==="NOT_ENABLED"?"NOT_ENABLED":"UNAVAILABLE");return;}
      if(value.origin!=="DATABASE"||!validDate(value.through)||!Array.isArray(value.contracts)||
        !value.contracts.length||!value.contracts.every((contract:MarketArchive["contracts"][number])=>
          validSymbol(contract.symbol)&&validDate(contract.expiry)&&Array.isArray(contract.bars)&&contract.bars.length>0&&contract.bars.every(validBar))){
        throw Error("Invalid archive response");
      }
      setConnection("AVAILABLE");
      // Keep the verified baseline when the connected archive ends earlier.
      if(value.through>=fallback.through)setArchive(value);
    }).catch(()=>{if(!disposed)setConnection("UNAVAILABLE");}).finally(()=>window.clearTimeout(timer));
    return ()=>{disposed=true;window.clearTimeout(timer);controller.abort();};
  },[enabled]);
  return {archive,connection};
}
