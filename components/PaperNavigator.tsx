"use client";
import {useEffect,useState,type FormEvent} from "react";
import Link from "next/link";
import {NO_TRADE} from "@/lib/research-decision";
import {notificationPreview,replayPaper,type PaperAssessment,type PaperEvent} from "@/lib/paper-journal";
import {ResearchContractSelector,useResearchContract} from "./ResearchContract";
import useMarketArchive from "./useMarketArchive";
import "./market-intelligence.css";

const storageKey="falcon-paper-journal-v1";

export default function PaperNavigator(){
  const {selection}=useResearchContract();
  const {archive}=useMarketArchive();
  const [events,setEvents]=useState<PaperEvent[]>([]);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [asOf,setAsOf]=useState(0);
  const [mode,setMode]=useState<PaperEvent["kind"]>("ENTRY");
  const [target,setTarget]=useState("");

  useEffect(()=>{
    try{
      const saved=sessionStorage.getItem(storageKey);
      if(saved)setEvents(replayPaper(JSON.parse(saved)).events);
      setReady(true);
    }catch{
      setError("Paper journal could not be restored. Existing entries were preserved.");
    }
    setAsOf(Date.now());
    const timer=setInterval(()=>setAsOf(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[]);
  const journal=replayPaper(events);
  const previews=notificationPreview(events,asOf);
  const expiries=archive.contracts.filter(contract=>contract.symbol===selection.product).map(contract=>contract.expiry).sort();

  function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!ready)return;
    setError("");
    try{
      // Read the authoritative tab log at submission, including immediately repeated submissions.
      const current=JSON.parse(sessionStorage.getItem(storageKey)??"[]") as PaperEvent[];
      const fields=new FormData(e.currentTarget);
      const field=(name:string)=>String(fields.get(name)??"").trim();
      const id=crypto.randomUUID();
      const entryKind=mode==="ENTRY";
      const base={id,positionId:entryKind?id:target,at:Date.now()};
      const amounts={lots:Number(field("lots")),price:field("price"),costPerLot:field("cost")||null};
      let event:PaperEvent;
      if(mode==="ENTRY"){
        if(!selection.expiry||!expiries.includes(selection.expiry))throw Error("Select an archived product and expiry");
        event={...base,kind:mode,contract:{product:selection.product,expiry:selection.expiry},
          side:field("side")==="SHORT"?"SHORT":"LONG",...amounts};
      }else if(mode==="EXIT"){
        event={...base,kind:mode,...amounts};
      }else{
        event={...base,kind:mode,assessment:{origin:"MANUAL",version:"manual-v1",
          state:field("assessment") as PaperAssessment["state"],reason:field("reason")}};
      }
      const updated=replayPaper([...current,event]).events;
      sessionStorage.setItem(storageKey,JSON.stringify(updated));
      setAsOf(base.at);
      setEvents(updated);
      e.currentTarget.reset();
    }catch(err){
      setError(err instanceof Error?err.message:"Paper event could not be saved");
    }
  }

  return <main className="ft-content mi-dashboard">
    <header><h1>Navigator · Manual paper journal</h1><strong role="status">{NO_TRADE}</strong></header>
    <section className="ft-panel mi-panel">
      <h2>Guardian · Capital protection</h2>
      <p>All prices and costs entered here are hypothetical. Broker execution, automated assessments and lot recommendations are disabled.</p>
      <p>Open notional uses the recorded entry price. Realized net P&amp;L requires explicit entry and exit costs.</p>
      <Link href="/risk">Risk controls</Link>
    </section>
    <section className="ft-panel mi-panel">
      <h2>Record paper event</h2>
      <p>Records are stored for this browser tab. Refresh replays the saved event history.</p>
      <div className="ft-segments">{(["ENTRY","EXIT","ASSESS"] as const).map(kind=>
        <button key={kind} type="button" aria-pressed={mode===kind} onClick={()=>{setMode(kind);setTarget("");}}>{kind}</button>)}</div>
      {mode==="ENTRY"&&<ResearchContractSelector expiries={expiries}/>}
      <form onSubmit={save} key={mode} className="mi-controls">
        {mode!=="ENTRY"&&<label>Open paper position <select required value={target} onChange={e=>setTarget(e.target.value)}>
          <option value="">Select position</option>{journal.positions.filter(p=>p.remaining>0).map(p=>
            <option key={p.id} value={p.id}>{p.side} {p.contract.product} {p.contract.expiry} · {p.remaining} lot(s) · {p.id.slice(0,8)}</option>)}
        </select></label>}
        {mode==="ENTRY"&&<label>Side <select name="side"><option>LONG</option><option>SHORT</option></select></label>}
        {mode==="ASSESS"?<>
          <label>Assessment <select name="assessment"><option>INTACT</option><option>WEAKENING</option><option>PROTECT</option><option>INVALID</option></select></label>
          <label>Reason <input name="reason" required maxLength={280}/></label>
        </>:<>
          <label>Lots <input name="lots" required type="number" min="1" max="1000000"/></label>
          <label>Simulated fill price <input name="price" required inputMode="decimal"/></label>
          <label>Costs/lot (₹, optional) <input name="cost" inputMode="decimal"/></label>
        </>}
        <button className="ft-icon" style={{width:"auto",paddingInline:10}} disabled={!ready}>Record simulation</button>
      </form>
      {error&&<p role="alert">{error}</p>}
    </section>
    <section className="ft-panel mi-panel">
      <h2>Paper positions</h2>
      {!journal.positions.length?<p>No paper positions recorded.</p>:<div className="ft-table-wrap"><table><thead><tr>
        <th>Position</th><th>Remaining lots</th><th>Open notional (₹)</th><th>Realized gross (₹)</th><th>Realized net (₹)</th><th>Manual assessment</th>
      </tr></thead><tbody>{journal.positions.map(p=><tr key={p.id}><th>{p.side} {p.contract.product} {p.contract.expiry} · {p.id.slice(0,8)}</th>
        <td>{p.remaining}</td><td>{p.openNotional}</td><td>{p.realizedGross}</td><td>{p.realizedNet??"Costs not supplied"}</td>
        <td>{p.assessment?`${p.assessment.state} · ${p.assessment.reason}`:"Unassessed"}</td></tr>)}</tbody></table></div>}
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
