"use client";

import {useEffect,useState} from "react";
import {deRoute,maxPages,type DeCatalog,type DeCursor,type DeEvent,type DePage} from "@/lib/de-synthetic-contract";
import {validatePage} from "@/lib/de-synthetic-consumer";

async function request<T>(query:URLSearchParams,signal:AbortSignal):Promise<T>{
  const response=await fetch(deRoute+"?"+query,{signal,cache:"no-store"});
  if(!response.ok)throw Error("Synthetic adapter unavailable ("+response.status+")");
  return response.json();
}

export function useDeCatalog(){
  const [data,setData]=useState<DeCatalog|null>(null);
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    request<DeCatalog>(new URLSearchParams(),controller.signal).then(result=>{
      if(result.mode!=="SYNTHETIC"||result.schema_version!=="0.1.0"||
        result.contracts.length!==4||new Set(result.contracts.map(row=>row.id)).size!==4||
        !result.cutoffs.length)throw Error("Invalid synthetic contract catalogue");
      if(!controller.signal.aborted)setData(result);
    }).catch(err=>{if(!controller.signal.aborted)setError(err.message);});
    return ()=>controller.abort();
  },[]);
  return {data,error};
}

type Ready={stage:number;page:DePage;events:DeEvent[]};
export function useDeContract(catalog:DeCatalog,contract:string){
  // The owning component is keyed by exact contract, allowing an unambiguous cursor reset.
  const [loaded,setLoaded]=useState<Ready|null>(null);
  const [attempt,setAttempt]=useState({stage:0,retry:0});
  const [status,setStatus]=useState<"LOADING"|"READY"|"ERROR">("LOADING");
  const [error,setError]=useState("");
  useEffect(()=>{
    const controller=new AbortController();
    const timer=window.setTimeout(()=>controller.abort("timeout"),12000);
    const stage=attempt.stage;
    setStatus("LOADING");
    setError("");
    async function load(){
      let cursor:DeCursor=loaded?.page.cursor??null;
      let after=loaded?.page.watermark.batch??0;
      let epoch=loaded?.page.watermark.epoch;
      let watermark:number|undefined;
      const events=[...(loaded?.events??[])];
      for(let count=0;count<maxPages;count++){
        const query=new URLSearchParams({contract,stage:String(stage)});
        if(cursor)query.set("cursor",JSON.stringify(cursor));
        const page=await request<DePage>(query,controller.signal);
        after=validatePage(page,contract,catalog.cutoffs[stage],epoch,after);
        if(watermark!==undefined&&watermark!==page.watermark.batch)throw Error("Watermark changed during page read");
        watermark=page.watermark.batch;
        epoch=page.watermark.epoch;
        cursor=page.cursor;
        events.push(...page.changes);
        if(!page.has_more){
          if(!controller.signal.aborted){setLoaded({stage,page,events});setStatus("READY");}
          return;
        }
      }
      throw Error("Synthetic page limit exceeded");
    }
    load().catch(err=>{
      if(controller.signal.aborted&&controller.signal.reason!=="timeout")return;
      setStatus("ERROR");
      setError(controller.signal.aborted?"Synthetic adapter timed out":err.message);
    }).finally(()=>window.clearTimeout(timer));
    return ()=>{window.clearTimeout(timer);controller.abort();};
    // A successful attempt commits the full stage. Changing loaded alone must not restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[attempt,catalog,contract]);
  return {loaded,status,error,refresh(){
    if(status==="LOADING")return;
    if(status==="ERROR")setAttempt(current=>({...current,retry:current.retry+1}));
    else if(attempt.stage+1<catalog.cutoffs.length)setAttempt({stage:attempt.stage+1,retry:0});
  }};
}
