"use client";
import {useState} from "react";
import Link from "next/link";
import {ResearchContractSelector,useResearchContract} from "./ResearchContract";
import {assembleTerminal,frames,guardian,internalPreviews,resolveContext,scenarios,
  type Frame,type Scenario} from "@/lib/research-terminal";
import {previewCutoff,terminalFixture} from "@/lib/research-terminal-fixtures";
import "./market-intelligence.css";

const utc=(value:number)=>new Date(value).toISOString();

export default function IntegratedResearchTerminal({parents}:{
  parents:readonly {id:string;name:string;features:string;dependency:string}[];
}){
  const {selection}=useResearchContract();
  const [frame,setFrame]=useState<Frame>(15);
  const [scenario,setScenario]=useState<Scenario>("WAIT");
  const [watches,setWatches]=useState<string[]>([]);
  const context=resolveContext(terminalFixture.catalog,selection.product,selection.expiry);
  const view=context?assembleTerminal(terminalFixture,context,previewCutoff):null;
  const candle=view?.candles.find(item=>item.frame===frame);
  const positional=view?.candles.find(item=>item.frame===60)?.ohlcv;
  const descriptive=candle?.ohlcv;
  const displacement=descriptive?Number(descriptive.close)-Number(descriptive.open):null;
  const gate=guardian({market:view?.quarantined.length?"QUARANTINED":candle?.state??"MISSING",
    qualification:"UNACCEPTED",expiry:"UNAVAILABLE",events:"UNAVAILABLE",position:"UNAVAILABLE",portfolio:"UNAVAILABLE",
    maxLoss:"UNAVAILABLE",intents:"UNAVAILABLE"});
  const previews=view?internalPreviews(view,scenario):[];
  const expiries=terminalFixture.catalog.filter(item=>item.product===selection.product).map(item=>item.expiry);

  return <main className="ft-content mi-dashboard">
    <header className="ft-hero mi-hero">
      <div><h1>Integrated Research Terminal</h1><p className="ft-muted">Synthetic fixture · QRI-005A corrective scope accepted</p></div>
      <div className="ft-decision" role="status"><strong>{gate.decision}</strong></div>
    </header>
    <ResearchContractSelector expiries={expiries}/>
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

    <div className="mi-primary">
      <section className="ft-panel mi-panel">
        <h2>FALCON 360 · Descriptive context</h2>
        <div className="ft-segments" role="group" aria-label="Observation timeframe">
          {frames.map(item=><button key={item} type="button" aria-pressed={frame===item} onClick={()=>setFrame(item)}>{item}m</button>)}
        </div>
        <dl className="mi-levels">
          <div><dt>Intraday interval</dt><dd>{frame}m · {candle?.state??"Unavailable"}</dd></div>
          <div><dt>Observed direction</dt><dd>{displacement===null?"Unavailable":displacement===0?"Flat fixture move":displacement>0?"Upward fixture move":"Downward fixture move"}</dd></div>
          <div><dt>Emerging movement</dt><dd>{displacement===null?"Unavailable":displacement.toFixed(1)+" points in completed fixture interval"}</dd></div>
          <div><dt>Positional context</dt><dd>{positional?positional.open+" → "+positional.close+" · 60m fixture":"Unavailable"}</dd></div>
        </dl>
        <p>Dominant direction and momentum predictions await scientific qualification.</p>
      </section>
      <section className="ft-panel mi-panel">
        <h2>FALCON Guardian · Fail-closed</h2>
        <p>Trading authority disabled. Numeric limits and event windows require approved configuration.</p>
        <dl className="mi-levels">{gate.reasons.map(item=><div key={item.gate}><dt>{item.gate}</dt><dd>{item.state}</dd></div>)}</dl>
        <Link href="/risk">Open existing risk controls</Link>
      </section>
    </div>

    <section className="ft-panel mi-panel">
      <h2>FALCON Radar · Contract comparison</h2>
      {view&&<p>Qualified freshness {view.qualifiedFreshness}. Latest accepted fixture receipt {view.fixtureLatestReceipt===null?"unavailable":utc(view.fixtureLatestReceipt)}. Quarantined rows {view.quarantined.length}.</p>}
      <div className="ft-table-wrap"><table><thead><tr><th>Instrument</th><th>Expiry</th><th>{frame}m interval</th><th>Close</th><th>Research watchlist</th></tr></thead>
        <tbody>{terminalFixture.catalog.map(item=>{
          const result=assembleTerminal(terminalFixture,item,previewCutoff);
          const row=result?.candles.find(entry=>entry.frame===frame);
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
      <section className="ft-panel mi-panel">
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

    <section className="ft-panel mi-panel">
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
