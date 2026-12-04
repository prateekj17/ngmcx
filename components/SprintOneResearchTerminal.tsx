"use client";
import {useMemo,useState} from "react";
import Link from "next/link";
import {Activity,BarChart3,Database,Layers3,ShieldCheck} from "lucide-react";
import CandleChart from "./CandleChart";
import type {MarketBar} from "@/lib/terminal-market";
import {ResearchContractSelector,useResearchContract} from "./ResearchContract";
import {assembleTerminal,frameHistory,frames,guardian,internalPreviews,resolveContext,scenarios,
  type Frame,type Scenario} from "@/lib/research-terminal";
import {previewCutoff,terminalFixture} from "@/lib/research-terminal-fixtures";
import "./market-intelligence.css";

const utc=(value:number)=>new Date(value).toISOString();
const ist=new Intl.DateTimeFormat("en-IN",{hour:"2-digit",minute:"2-digit",hourCycle:"h23",timeZone:"Asia/Kolkata"});
const chartTime=(stamp:string)=>ist.format(new Date(stamp));

export default function IntegratedResearchTerminal({parents}:{
  parents:readonly {id:string;name:string;features:string;dependency:string}[];
}){
  const {selection}=useResearchContract();
  const [active,setActive]=useState<number|null>(null);
  const [frame,setFrame]=useState<Frame>(15);
  const [scenario,setScenario]=useState<Scenario>("WAIT");
  const [watches,setWatches]=useState<string[]>([]);
  const context=resolveContext(terminalFixture.catalog,selection.product,selection.expiry);
  const views=useMemo(()=>terminalFixture.catalog.map(item=>assembleTerminal(terminalFixture,item,previewCutoff)),[]);
  const view=views.find(item=>item?.context===context);
  const history=useMemo(()=>frameHistory(view?.candles??[],frame),[view,frame]);
  const candle=history.at(-1);
  const chart=useMemo(()=>{
    // Show the latest contiguous complete run, ending before any trailing unavailable slot.
    const completed:MarketBar[]=[];
    let previousEnd:number|null=null;
    for(const row of history){
      if(!row.ohlcv)continue;
      if(previousEnd!==null&&row.startMs!==previousEnd)completed.length=0;
      const {open,high,low,close,volume}=row.ohlcv;
      completed.push([utc(row.startMs),Number(open),Number(high),Number(low),Number(close),Number(volume)]);
      previousEnd=row.endMs;
    }
    return completed.slice(-60);
  },[history]);
  const inspected=chart[active??chart.length-1]??chart.at(-1);
  const positional=frameHistory(view?.candles??[],60).at(-1)?.ohlcv;
  const descriptive=candle?.ohlcv;
  const displacement=descriptive?Number(descriptive.close)-Number(descriptive.open):null;
  const gate=guardian({market:view?.quarantined.length?"QUARANTINED":candle?.state??"MISSING",
    qualification:"UNACCEPTED",expiry:"UNAVAILABLE",events:"UNAVAILABLE",position:"UNAVAILABLE",portfolio:"UNAVAILABLE",
    maxLoss:"UNAVAILABLE",intents:"UNAVAILABLE"});
  const previews=view?internalPreviews(view,scenario):[];
  const expiries=terminalFixture.catalog.filter(item=>item.product===selection.product).map(item=>item.expiry);

  const selectedVolume=candle?.ohlcv?.volume;
  const metrics=[
    {label:"Volume",icon:BarChart3,state:selectedVolume===undefined?"UNAVAILABLE":"SYNTHETIC",value:selectedVolume,receiptMs:candle?.clocks?.receiptMs},
    {label:"Open interest",icon:Activity,...view?.market.openInterest},
    {label:"Market depth",icon:Layers3,...view?.market.depth},
  ];

  return <main className="ft-content mi-dashboard">
    <header className="ft-hero mi-hero">
      <div><h1>Integrated Research Terminal</h1><p className="ft-muted">Synthetic UAT · December 2026 and January 2027 MCX fixtures</p></div>
      <div className="ft-decision" role="status"><strong>{gate.decision}</strong></div>
    </header>
    <ResearchContractSelector expiries={expiries} onChange={()=>setActive(null)}/>
    <nav className="mi-jump" aria-label="Research terminal sections">
      <a href="#market">Market</a><a href="#radar">Radar</a><a href="#navigator">Navigator</a><a href="#guardian">Guardian</a><a href="#lab">Strategy Lab</a>
    </nav>
    <div className="mi-metrics">
      {metrics.map(({label,icon:Icon,state,value,receiptMs})=><section className="ft-panel mi-metric" key={label} aria-label={label}>
        <h2><Icon size={16} aria-hidden/> {label}</h2>
        <strong>{value??"—"}</strong><small className="mi-state" data-state={state??"UNAVAILABLE"}>{state??"UNAVAILABLE"}</small>
        <small>{receiptMs?<>Fixture receipt <time dateTime={utc(receiptMs)}>{chartTime(utc(receiptMs))} IST</time></>:"Receipt unavailable"}</small>
      </section>)}
      <section className="ft-panel mi-metric" aria-label="Data connection">
        <h2><Database size={16} aria-hidden/> Data connection</h2>
        <strong>Local fixture</strong><small className="mi-state" data-state="SYNTHETIC">SYNTHETIC</small>
        <small>Qualified data unavailable</small>
      </section>
    </div>
    <div className="mi-primary">
      <section id="market" className="ft-panel mi-panel mi-chart">
        <div className="mi-panel-head">
          <h2><Activity size={18} aria-hidden/> Market Intelligence</h2>
          <span className="ft-muted">{context?context.instrument:"Select a contract"} · IST</span>
        </div>
        <div className="ft-segments" role="group" aria-label="Observation timeframe">
          {frames.map(item=><button key={item} type="button" aria-pressed={frame===item} onClick={()=>{setFrame(item);setActive(null);}}>{item}m</button>)}
        </div>
        {chart.length?<CandleChart bars={chart} average={[]} active={active} setActive={setActive} formatLabel={chartTime}
          overlayLabel="synthetic fixture prices"/>:<p className="mi-empty">Select an exact fixture contract to view candles.</p>}
        {inspected&&<div className="mi-ohlc" aria-label="Inspected candle">
          <time dateTime={inspected[0]}>{chartTime(inspected[0])} IST</time>
          {["Open","High","Low","Close","Volume"].map((label,index)=><span key={label}>{label} <b>{inspected[index+1]}</b></span>)}
        </div>}
        <dl className="mi-levels">
          <div><dt>Intraday interval</dt><dd>{frame}m · {candle?.state??"Unavailable"}</dd></div>
          <div><dt>Observed direction</dt><dd>{displacement===null?"Unavailable":displacement===0?"Flat fixture move":displacement>0?"Upward fixture move":"Downward fixture move"}</dd></div>
          <div><dt>Completed-interval displacement</dt><dd>{displacement===null?"Unavailable":`${displacement>=0?"+":""}${displacement.toFixed(1)} pts`}</dd></div>
          <div><dt>Positional context</dt><dd>{positional?positional.open+" → "+positional.close+" · 60m fixture":"Unavailable"}</dd></div>
        </dl>
        {candle&&candle.state!=="COMPLETE"&&<p>Latest interval {candle.state.toLowerCase()}. Chart ends at the prior complete interval.</p>}
        <p>Momentum qualification pending.</p>
      </section>
      <section id="guardian" className="ft-panel mi-panel">
        <h2><ShieldCheck size={18} aria-hidden/> FALCON Guardian</h2>
        <p>Trading authority disabled. Numeric limits and event windows require approved configuration.</p>
        <dl className="mi-levels">{gate.reasons.map(item=><div key={item.gate}><dt>{item.gate}</dt><dd>{item.state}</dd></div>)}</dl>
        <Link href="/risk">Open existing risk controls</Link>
      </section>
    </div>

    <section className="ft-panel mi-panel" aria-label="Exact contract context">
      <h2>Shared contract context</h2>
      {context?<dl className="mi-levels">
        <div><dt>Exact instrument</dt><dd style={{overflowWrap:"anywhere",minWidth:0}}>{context.instrument} · {context.contractId}</dd></div>
        <div><dt>Classification and expiry</dt><dd>{context.product==="NATURALGAS"?"Standard":"Mini"} · {context.expiry}</dd></div>
        <div><dt>Session and cutoff UTC</dt><dd>{context.sessionId} · {utc(previewCutoff)}</dd></div>
        <div><dt>Reviewed fixture session UTC</dt><dd>{utc(context.sessionOpenMs)} → {utc(context.sessionCloseMs)}</dd></div>
        <div><dt>Source, tick and lot multiplier</dt><dd>{context.source} · {context.tick} · {context.lotMultiplier}</dd></div>
      </dl>:<p>Select an exact fixture expiry to load evidence.</p>}
    </section>

    <section id="radar" className="ft-panel mi-panel">
      <h2>FALCON Radar · Contract comparison</h2>
      {view&&<p>Qualified freshness {view.qualifiedFreshness}. Latest accepted fixture receipt {view.fixtureLatestReceipt===null?"unavailable":utc(view.fixtureLatestReceipt)}. Quarantined rows {view.quarantined.length}.</p>}
      <div className="ft-table-wrap"><table><thead><tr><th>Instrument</th><th>Expiry</th><th>{frame}m interval</th><th>Close</th><th>Research watchlist</th></tr></thead>
        <tbody>{terminalFixture.catalog.map((item,index)=>{
          const row=frameHistory(views[index]?.candles??[],frame).at(-1);
          return <tr key={item.contractId}><th scope="row">{item.product} · {item.instrument}</th><td>{item.expiry}</td><td>{row?.state??"Unavailable"}</td>
            <td>{row?.ohlcv?.close??"Unavailable"}</td><td>
              <button type="button" aria-pressed={watches.includes(item.contractId)}
                aria-label={`Watch ${item.instrument}`} onClick={()=>setWatches(current=>current.includes(item.contractId)?
                  current.filter(key=>key!==item.contractId):[...current,item.contractId])}>{watches.includes(item.contractId)?"Watching":"Watch"}</button>
            </td></tr>;
        })}</tbody>
      </table></div>
    </section>

    <div className="mi-primary">
      <section id="navigator" className="ft-panel mi-panel">
        <h2>FALCON Precision and Navigator</h2>
        <label>Synthetic scenario <select aria-label="Synthetic scenario" value={scenario} onChange={event=>setScenario(event.target.value as Scenario)}>
          {scenarios.map(item=><option key={item}>{item}</option>)}
        </select></label>
        <p data-testid="scenario-preview">{view?`Synthetic state preview · ${scenario}`:"Exact fixture contract required"}</p>
        <p>Action disabled. Manual paper records are managed in the existing journal.</p>
        <Link href="/navigator">Open manual paper journal</Link>
      </section>
      <section className="ft-panel mi-panel">
        <h2>FALCON Connect · Internal previews</h2>
        <p>Delivery disabled</p>
        {previews.length?<ul>{previews.map(item=><li key={item.id}>{item.message}</li>)}</ul>:<p>No fixture events selected.</p>}
      </section>
    </div>

    <section id="lab" className="ft-panel mi-panel">
      <h2>FALCON Lab · Research evidence</h2>
      <p>QRI-005A v0.1.1-review · PASS for the tested synthetic corrective scope.</p>
      <p>Freeze evidence · 26 QRI-002 tests, 52 QRI-003 vectors, 30 engine and integration methods, and byte-identical chronological replay.</p>
      <p>QR-I01 cohort integrity accepted in synthetic tests. Independently authored scientific fixtures, the joint technical contract, the durable research ledger and founder traceability remain open.</p>
      <p>Independent scientific validation, genuine-data enrollment and predictive activation remain pending. Historical and prospective enrollment are blocked.</p>
      <div className="ft-table-wrap"><table><thead><tr><th>Frozen parent</th><th>Evidence required</th><th>Outstanding acceptance</th></tr></thead>
        <tbody>{parents.map(parent=><tr key={parent.id}><th scope="row">{parent.name}</th><td>{parent.features}</td><td>{parent.dependency}</td></tr>)}</tbody></table></div>
      <details><summary>Append-only fixture research ledger</summary>
        {view?.events.length?<ol>{view.events.map(row=><li key={row.id}>{utc(row.recordedMs)} · {row.id} · {
          row.event.type==="CORRECTION"?`Supersedes ${row.event.supersedes} · ${row.event.reason}`:row.event.envelope.schema
        }</li>)}</ol>:<p>No fixture ledger selected.</p>}
      </details>
      <Link href="/scientific-readiness">Open scientific readiness</Link>
    </section>
  </main>;
}
