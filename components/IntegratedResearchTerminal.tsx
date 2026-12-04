"use client";

import {useMemo,useState} from "react";
import Link from "next/link";
import {Activity,BarChart3,Database,Layers3,ShieldCheck} from "lucide-react";
import {fields,type DeCatalog,type DeContract} from "@/lib/de-synthetic-contract";
import {candleHistory} from "@/lib/de-synthetic-consumer";
import {NO_TRADE} from "@/lib/research-decision";
import {useDeCatalog,useDeContract} from "./useDeSyntheticAdapter";
import CandleChart from "./CandleChart";
import "./market-intelligence.css";

const ist=new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",fractionalSecondDigits:3,timeZone:"Asia/Kolkata",hourCycle:"h23"});
const hour=new Intl.DateTimeFormat("en-IN",{hour:"2-digit",minute:"2-digit",timeZone:"Asia/Kolkata",hourCycle:"h23"});
const chartTime=(stamp:string)=>hour.format(new Date(stamp));
const time=(stamp:number|null|undefined)=>stamp==null?"Unavailable":ist.format(stamp)+" IST";
const labels=["Price","Volume","Open interest","Market depth"];
const icons=[Activity,BarChart3,Database,Layers3];
const timeframes=["1m","30m","Daily"] as const;
type Frame=typeof timeframes[number];
type Lifecycle={id:string;entry:string|null;entry_price:number|null;exit:string|null;exit_price:number|null;trigger:string;residual:number;net_fixture_currency:number|null};

function Desk({catalog,contract}:{catalog:DeCatalog;contract:DeContract}){
  const {loaded,status,error,refresh}=useDeContract(catalog,contract.id);
  const [active,setActive]=useState<number|null>(null);
  const [windowSize,setWindowSize]=useState(30);
  const [frame,setFrame]=useState<Frame>("1m");
  const history=useMemo(()=>candleHistory(loaded?.events??[]),[loaded]);
  const visible=useMemo(()=>history.bars.slice(-windowSize),[history,windowSize]);
  const inspected=visible[active??visible.length-1]??visible.at(-1);
  const snapshot=loaded?.page.snapshot;
  const evidence=snapshot&&"kind" in snapshot?snapshot:null;

  return <>
    <section className="ft-panel mi-panel" aria-label="Adapter connection">
      <div className="mi-panel-head">
        <h2><Database size={18} aria-hidden/> {contract.id}</h2>
        <button type="button" disabled={status==="LOADING"||status==="READY"&&loaded?.stage===catalog.cutoffs.length-1}
          onClick={()=>{setActive(null);refresh();}}>{status==="ERROR"?"Retry synthetic read":"Advance synthetic cutoff"}</button>
      </div>
      <p role="status">{status==="READY"?`Synthetic cutoff ${(loaded?.stage??0)+1} of ${catalog.cutoffs.length}`:
        status==="LOADING"?"Reading bounded synthetic pages…":"Synthetic adapter read failed"}</p>
      {error&&<p role="alert">{error}. {loaded?"Prior committed view retained at the cutoff below.":"Contract evidence unavailable."}</p>}
      <p>{catalog.transport==="PYTHON"?"Local Python adapter":"Recorded adapter replay"} · DE v{catalog.schema_version} · Qualified freshness unavailable</p>
    </section>

    <div className="mi-metrics">
      {fields.map((key,index)=>{
        const field=snapshot?.fields[key];
        const Icon=icons[index];
        return <section className="ft-panel mi-metric" key={key} aria-label={labels[index]}>
          <h2><Icon size={16} aria-hidden/> {labels[index]}</h2>
          <strong>{field?.value??"—"}</strong>
          <small className="mi-state" data-state={field?.state}>{field?.state??"UNAVAILABLE"} · SYNTHETIC</small>
          <small>Source {time(field?.source_ms)}</small>
        </section>;
      })}
    </div>
    <div className="mi-primary">
      <section id="market" className="ft-panel mi-panel mi-chart">
        <div className="mi-panel-head"><h2>Market Intelligence</h2><small>{contract.maturity} · {contract.size_class}</small></div>
        <div className="ft-segments" role="group" aria-label="Observation timeframe">
          {timeframes.map(value=><button type="button" key={value} aria-pressed={frame===value}
            onClick={()=>{setActive(null);setFrame(value);}}>{value}</button>)}
        </div>
        {frame!=="1m"?<p role="status">{frame} candles gated pending joint ratification of aggregation and session rules.</p>:<>
          <label>Visible candles <select value={windowSize} onChange={event=>{setActive(null);setWindowSize(Number(event.target.value));}}>
            <option value={12}>12</option><option value={30}>30</option><option value={60}>60</option>
          </select></label>
          {visible.length?<CandleChart bars={visible} average={[]} active={active} setActive={setActive}
            formatLabel={chartTime} overlayLabel="native synthetic DE candle tape" slotMs={60000}/>:<p>No visible one-minute candle evidence.</p>}
          {inspected&&<div className="mi-ohlc" aria-label="Inspected candle">
            <time dateTime={inspected[0]}>{chartTime(inspected[0])} IST</time>
            {["Open","High","Low","Close","Volume"].map((label,index)=><span key={label}>{label} <b>{inspected[index+1]}</b></span>)}
            <span>Displacement <b>{(inspected[4]-inspected[1]).toFixed(2)}</b></span>
          </div>}
          <p>{history.bars.length} observed candles · {history.invalid} invalid · {history.unresolved} unresolved. Empty slots remain gaps.</p>
        </>}
      </section>
      <section id="guardian" className="ft-panel mi-panel">
        <h2><ShieldCheck size={18} aria-hidden/> Guardian</h2>
        <p>Scientific qualification unavailable.</p>
        <p>Risk, lot and expiry semantics gated pending joint ratification. The DE maturity is a fixture month.</p>
        <Link href="/navigator">Open manual Paper Navigator</Link>
      </section>
    </div>

    <section className="ft-panel mi-panel" aria-label="Data provenance">
      <h2>Data provenance</h2>
      <dl className="mi-levels">
        <div><dt>Cutoff</dt><dd>{time(loaded?.page.cutoff_ms)}</dd></div>
        <div><dt>Read watermark</dt><dd>{loaded?`${loaded.page.watermark.epoch} / ${loaded.page.watermark.batch}`:"Unavailable"}</dd></div>
        <div><dt>Snapshot source and capture</dt><dd>{evidence?`${evidence.source} / ${evidence.capture_id}`:"Unavailable"}</dd></div>
        <div><dt>Event / Available</dt><dd>{time(evidence?.event_ms)} / {time(evidence?.availability_ms)}</dd></div>
        <div><dt>Trusted receipt / Commit</dt><dd>{time(evidence?.receipt_ms)} / {time(evidence?.committed_ms)}</dd></div>
        <div><dt>Snapshot batch</dt><dd>{evidence?.batch??"Unavailable"}</dd></div>
      </dl>
      <details><summary>Integrity references</summary>
        <p style={{overflowWrap:"anywhere"}}>Fixture SHA-256 {catalog.digest}</p>
        <p style={{overflowWrap:"anywhere"}}>Snapshot SHA-256 {evidence?.raw_sha256??"Unavailable"}</p>
      </details>
    </section>
  </>;
}

export default function IntegratedResearchTerminal({parents,lifecycle}:{
  parents:readonly {id:string;name:string;features:string;dependency:string}[];lifecycle:Lifecycle[];
}){
  const {data,error}=useDeCatalog();
  const [contractId,setContractId]=useState("");
  const [watch,setWatch]=useState<string[]>([]);
  const [caseId,setCaseId]=useState("");
  const contract=data?.contracts.find(item=>item.id===contractId);
  const detail=lifecycle.find(item=>item.id===caseId);
  return <main className="ft-content mi-dashboard">
    <header className="ft-hero mi-hero">
      <div><h1>Integrated Research Terminal</h1><p className="ft-muted">Sprint 002 · DE synthetic UAT</p></div>
      <div className="ft-decision" role="status"><strong>{NO_TRADE}</strong></div>
    </header>
    <nav className="mi-jump" aria-label="Research terminal sections">
      <a href="#market">Market</a><a href="#radar">Radar</a><Link href="/navigator">Navigator</Link><a href="#guardian">Guardian</a><a href="#lab">Strategy Lab</a>
    </nav>
    <section className="ft-panel mi-panel">
      <div className="mi-controls"><label>Exact DE contract <select value={contractId} disabled={!data}
        onChange={event=>setContractId(event.target.value)}>
        <option value="">Select contract</option>
        {data?.contracts.map(item=><option key={item.id} value={item.id}>{item.maturity} · {item.size_class}</option>)}
      </select></label><Link href="/integrated-research/sprint-001">Sprint 001 terminal</Link></div>
      {error?<p role="alert">{error}. Synthetic evidence unavailable.</p>:!data?<p role="status">Loading DE synthetic catalogue…</p>:
        !contract?<p>Select an exact contract to start at the first replay cutoff.</p>:null}
    </section>
    {data&&contract&&<Desk key={contract.id} catalog={data} contract={contract}/>}
    <section id="radar" className="ft-panel mi-panel">
      <h2>Radar · Synthetic watchlist</h2>
      <div className="ft-table-wrap"><table><thead><tr><th>Exact contract</th><th>Maturity</th><th>Watch</th></tr></thead>
        <tbody>{data?.contracts.map(item=><tr key={item.id}><th scope="row"><button type="button"
          aria-pressed={item.id===contractId} onClick={()=>setContractId(item.id)}>{item.id}</button></th><td>{item.maturity}</td><td>
          <button type="button" aria-pressed={watch.includes(item.id)} aria-label={`Watch ${item.id}`} onClick={()=>
            setWatch(current=>current.includes(item.id)?current.filter(key=>key!==item.id):[...current,item.id])}>
            {watch.includes(item.id)?"Watching":"Watch"}</button></td></tr>)}</tbody></table></div>
    </section>
    <section id="lab" className="ft-panel mi-panel">
      <h2>Strategy Lab · QR Sprint 001 lifecycle evidence</h2>
      <p>128 sealed normalized reference cases matched. Independent raw-tape acceptance, scientific qualification and enrollment are pending.</p>
      <div className="mi-controls"><label>Sealed lifecycle case <select value={caseId} onChange={event=>setCaseId(event.target.value)}>
        <option value="">Select case</option>{lifecycle.map(item=><option key={item.id}>{item.id}</option>)}
      </select></label></div>
      {detail&&<dl className="mi-levels">
        <div><dt>Expected trigger</dt><dd>{detail.trigger}</dd></div>
        <div><dt>Entry / Exit record</dt><dd>{detail.entry??"Unavailable"} / {detail.exit??"Unresolved or absent"}</dd></div>
        <div><dt>Entry / Exit fixture price</dt><dd>{detail.entry_price??"—"} / {detail.exit_price??"—"}</dd></div>
        <div><dt>Residual fixture lots</dt><dd>{detail.residual}</dd></div>
        <div><dt>Expected fixture net</dt><dd>{detail.net_fixture_currency??"Unavailable"}</dd></div>
      </dl>}
      <div className="ft-table-wrap"><table><thead><tr><th>Frozen parent</th><th>Evidence required</th><th>Outstanding acceptance</th></tr></thead>
        <tbody>{parents.map(parent=><tr key={parent.id}><th scope="row">{parent.name}</th><td>{parent.features}</td><td>{parent.dependency}</td></tr>)}</tbody></table></div>
      <Link href="/scientific-readiness">Open scientific readiness</Link>
    </section>
  </main>;
}
