"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {NO_TRADE} from "@/lib/research-decision";
import {notificationPreview,replayPaper,type PaperAssessment,type PaperEvent} from "@/lib/paper-journal";
import {ResearchContractSelector,useResearchContract} from "./ResearchContract";
import {exportPaper,mergePaperHistory,paperStorageKey,restorePaper,updateLocalPaper} from "@/lib/paper-retention";
import useMarketArchive from "./useMarketArchive";
import "./market-intelligence.css";

export default function PaperNavigator({isolated=false}:{isolated?:boolean}){
  const {selection}=useResearchContract();
  const {archive}=useMarketArchive(!isolated);
  const [events,setEvents]=useState<PaperEvent[]>([]);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [asOf,setAsOf]=useState(0);
  const [mode,setMode]=useState<PaperEvent["kind"]>("ENTRY");
  const [target,setTarget]=useState("");
  const [exitPlan,setExitPlan]=useState<"MANUAL"|"PARTIAL"|"FULL">("MANUAL");

  useEffect(()=>{
    let mounted=true;
    function refresh(){
      updateLocalPaper(current=>current).then(current=>{
        if(mounted){setEvents(current);setReady(true);}
      }).catch(()=>{
        if(mounted){setReady(false);setError("Local paper history unavailable or failed integrity verification. Existing data was preserved.");}
      });
    }
    refresh();
    const onStorage=(event:StorageEvent)=>{
      if(event.key===paperStorageKey&&event.newValue!==null){
        restorePaper(event.newValue).then(current=>{if(mounted)setEvents(current);})
          .catch(()=>{if(mounted){setReady(false);setError("Local paper history failed integrity verification.");}});
      }
    };
    window.addEventListener("storage",onStorage);
    setAsOf(Date.now());
    const timer=setInterval(()=>setAsOf(Date.now()),1000);
    return ()=>{mounted=false;clearInterval(timer);window.removeEventListener("storage",onStorage);};
  },[]);
  const journal=replayPaper(events);
  const targetPosition=journal.positions.find(position=>position.id===target);
  function manage(kind:PaperEvent["kind"],id:string,plan:typeof exitPlan="MANUAL"){
    setMode(kind);
    setTarget(id);
    setExitPlan(plan);
  }
  const previews=notificationPreview(events,asOf);
  const expiries=archive.contracts.filter(contract=>contract.symbol===selection.product).map(contract=>contract.expiry).sort();

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!ready)return;
    setError("");
    try{
      const form=e.currentTarget;
      const fields=new FormData(form);
      const field=(name:string)=>String(fields.get(name)??"").trim();
      const id=crypto.randomUUID();
      const entryKind=mode==="ENTRY";
      const base={id,positionId:entryKind?id:target,at:Date.now()};
      const amounts={lots:mode==="EXIT"&&exitPlan==="FULL"?targetPosition?.remaining??0:Number(field("lots")),price:field("price"),costPerLot:field("cost")||null};
      let event:PaperEvent;
      if(mode==="ENTRY"){
        if(!selection.expiry||!expiries.includes(selection.expiry))throw Error("Select an archived product and expiry");
        event={...base,kind:mode,contract:{product:selection.product,expiry:selection.expiry},
          side:field("side")==="SHORT"?"SHORT":"LONG",...amounts};
      }else if(mode==="EXIT"){
        event={...base,kind:mode,...amounts};
      }else if(mode==="CORRECT"){
        const original=journal.events.find(item=>item.id===target);
        const supersedes=journal.heads.get(target);
        if(!original||!supersedes)throw Error("Select a recorded fill");
        event={...base,kind:mode,positionId:original.positionId,targetId:target,supersedes,reason:field("reason"),...amounts};
      }else{
        event={...base,kind:mode,assessment:{origin:"MANUAL",version:"manual-v1",
          state:field("assessment") as PaperAssessment["state"],reason:field("reason")}};
      }
      const updated=await updateLocalPaper(current=>{
        if(event.kind==="EXIT"&&exitPlan!=="MANUAL"){
          const remaining=replayPaper(current).positions.find(position=>position.id===event.positionId)?.remaining;
          if(!remaining||exitPlan==="PARTIAL"&&event.lots>=remaining||exitPlan==="FULL"&&event.lots!==remaining){
            throw Error("Exit size no longer matches remaining paper exposure. Review the position and retry.");
          }
        }
        return replayPaper([...current,event]).events;
      });
      setAsOf(base.at);
      setEvents(updated);
      form.reset();
    }catch(err){
      setError(err instanceof Error?err.message:"Paper event could not be saved");
    }
  }

  async function download(){
    setError("");
    try{
      const current=await updateLocalPaper(records=>records);
      const blob=new Blob([await exportPaper(current)],{type:"application/json"});
      const url=URL.createObjectURL(blob);
      const link=document.createElement("a");
      link.href=url;
      link.download="falcon-paper-journal-v1.json";
      link.click();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
    }catch(err){setError(err instanceof Error?err.message:"Export failed");}
  }

  async function restore(file:File){
    setError("");
    setNotice("");
    try{
      const incoming=await restorePaper(await file.text());
      setEvents(await updateLocalPaper(current=>mergePaperHistory(current,incoming)));
      setReady(true);
      setNotice("Journal restored and verified.");
    }catch(err){setError(err instanceof Error?err.message:"Restore failed");}
  }

  return <main className="ft-content mi-dashboard">
    <header><h1>Navigator · Manual paper journal</h1><strong role="status">{NO_TRADE}</strong></header>
    <section className="ft-panel mi-panel">
      <h2>Guardian · Capital protection</h2>
      <p>All prices and costs entered here are hypothetical. Broker execution, automated assessments and lot recommendations are disabled.</p>
      {isolated&&<p>Manual journal uses its existing paper expiry dates. DE fixture months are displayed separately in the research terminal.</p>}
      <p>Open notional uses the recorded entry price. Realized net P&amp;L requires explicit entry and exit costs.</p>
      <Link href="/risk">Risk controls</Link>
    </section>
    <section className="ft-panel mi-panel">
      <h2>Record paper event</h2>
      <p>History is retained in this browser profile. Export a checked copy before clearing browser data or moving devices.</p>
      <div className="mi-controls">
        <button type="button" onClick={download} disabled={!ready}>Export paper journal</button>
        <label>Restore paper journal <input type="file" accept=".json,application/json" onChange={e=>{
          const file=e.target.files?.[0];
          if(file)void restore(file);
          e.target.value="";
        }}/></label>
      </div>
      <div className="ft-segments">{(["ENTRY","EXIT","ASSESS","CORRECT"] as const).map(kind=>
        <button key={kind} type="button" aria-pressed={mode===kind} onClick={()=>manage(kind,"")}>{kind}</button>)}</div>
      {mode==="ENTRY"&&<ResearchContractSelector expiries={expiries}/>}
      {mode==="EXIT"&&exitPlan!=="MANUAL"&&<p>{exitPlan==="PARTIAL"?"Record manual partial booking":"Record manual full exit"} · {targetPosition?.remaining??0} lots remain.</p>}
      <form onSubmit={save} key={mode+exitPlan} className="mi-controls">
        {(mode==="EXIT"||mode==="ASSESS")&&<label>Open paper position <select required value={target} onChange={e=>setTarget(e.target.value)}>
          <option value="">Select position</option>{journal.positions.filter(p=>p.remaining>0).map(p=>
            <option key={p.id} value={p.id}>{p.side} {p.contract.product} {p.contract.expiry} · {p.remaining} lot(s) · {p.id.slice(0,8)}</option>)}
        </select></label>}
        {mode==="CORRECT"&&<>
          <label>Recorded fill <select required value={target} onChange={e=>setTarget(e.target.value)}>
            <option value="">Select original fill</option>{journal.events.filter(item=>item.kind==="ENTRY"||item.kind==="EXIT").map(item=>
              <option key={item.id} value={item.id}>{item.kind} · {item.positionId.slice(0,8)} · {new Date(item.at).toISOString()} · {item.id.slice(0,8)}</option>)}
          </select></label>
          <label>Correction reason <input name="reason" required maxLength={280}/></label>
        </>}
        {mode==="ENTRY"&&<label>Side <select name="side"><option>LONG</option><option>SHORT</option></select></label>}
        {mode==="ASSESS"?<>
          <label>Assessment <select name="assessment" defaultValue={mode==="ASSESS"&&target?"PROTECT":"INTACT"}><option>INTACT</option><option>WEAKENING</option><option>PROTECT</option><option>INVALID</option></select></label>
          <label>Reason <input name="reason" required maxLength={280}/></label>
        </>:<>
          {mode==="EXIT"&&exitPlan==="FULL"?<p>Full exit size {targetPosition?.remaining??0} lots</p>:
            <label>Lots <input name="lots" required type="number" min="1" max={
              mode==="EXIT"&&exitPlan==="PARTIAL"?Math.max(1,(targetPosition?.remaining??1)-1):1000000}/></label>}
          <label>Simulated fill price <input name="price" required inputMode="decimal"/></label>
          <label>Costs/lot (₹, optional) <input name="cost" inputMode="decimal"/></label>
        </>}
        <button className="ft-icon" style={{width:"auto",paddingInline:10}} disabled={!ready}>{mode==="CORRECT"?"Append fill correction":"Record simulation"}</button>
      </form>
      {error&&<p role="alert">{error}</p>}
      {notice&&<p role="status">{notice}</p>}
    </section>
    <section className="ft-panel mi-panel">
      <h2>Paper positions</h2>
      {!journal.positions.length?<p>No paper positions recorded.</p>:<div className="ft-table-wrap"><table><thead><tr>
        <th>Position</th><th>Remaining lots</th><th>Open notional (₹)</th><th>Realized gross (₹)</th><th>Realized net (₹)</th><th>Manual assessment</th><th>Paper management</th>
      </tr></thead><tbody>{journal.positions.map(p=><tr key={p.id}><th>{p.side} {p.contract.product} {p.contract.expiry} · {p.id.slice(0,8)}</th>
        <td>{p.remaining}</td><td>{p.openNotional}</td><td>{p.realizedGross}</td><td>{p.realizedNet??"Costs not supplied"}</td>
        <td>{p.assessment?`${p.assessment.state} · ${p.assessment.reason}`:"Unassessed"}</td><td>
          {p.remaining>0?<div className="mi-controls">
            <button type="button" disabled={p.remaining<2} onClick={()=>manage("EXIT",p.id,"PARTIAL")}>Book partial</button>
            <button type="button" onClick={()=>manage("ASSESS",p.id)}>Record protection note</button>
            <button type="button" onClick={()=>manage("EXIT",p.id,"FULL")}>Record full exit</button>
          </div>:"Closed"}
        </td></tr>)}</tbody></table></div>}
    </section>
    <section className="ft-panel mi-panel">
      <h2>Paper event audit</h2>
      <ul>{journal.events.map(event=><li key={event.id}>
        {event.kind} · {event.id} · {new Date(event.at).toISOString()}
        {(event.kind==="ENTRY"||event.kind==="EXIT"||event.kind==="CORRECT")&&
          ` · ${event.lots} lot(s) at ${event.price} · costs/lot ${event.costPerLot??"unknown"}`}
        {event.kind==="CORRECT"&&` · replaces ${event.supersedes} · ${event.reason}`}
      </li>)}</ul>
    </section>
    <section className="ft-panel mi-panel">
      <h2>Telegram event preview · Delivery disabled</h2>
      <p>Paper entry, exit and manual assessment events expire locally after 15 minutes.</p>
      {!previews.length?<p>No preview events.</p>:<ul>{previews.map(event=><li key={event.id}>
        {event.message} · {event.positionId.slice(0,8)} · {event.status} · expires {new Date(event.expiresAt).toISOString()}
      </li>)}</ul>}
    </section>
  </main>;
}
