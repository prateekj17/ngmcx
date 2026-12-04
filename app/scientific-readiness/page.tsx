import Link from "next/link";
import {NO_TRADE} from "@/lib/research-decision";
import {parents,quantAssessmentGate,syntheticOperationsView,syntheticScientificView} from "@/lib/scientific-readiness";
import {featureFixture,fixtureCutoff,operationsFixture,quarantineFixture} from "@/lib/scientific-readiness-fixtures";
import "@/components/market-intelligence.css";

const utc=(value:number)=>new Date(value).toISOString();

export default function ScientificReadiness(){
  const science=syntheticScientificView(featureFixture,featureFixture.contract,fixtureCutoff);
  const rejected=syntheticScientificView(quarantineFixture,quarantineFixture.contract,fixtureCutoff);
  const operations=syntheticOperationsView(operationsFixture,fixtureCutoff);
  const navigator=quantAssessmentGate();
  return <main className="ft-content mi-dashboard">
    <header className="ft-hero mi-hero">
      <div><h1>Scientific integration readiness</h1><p className="ft-muted">QRI-003 parity and QRI-004 interface review · Synthetic evidence only</p></div>
      <div className="ft-decision" role="status"><strong>{NO_TRADE}</strong></div>
    </header>
    <section className="ft-panel mi-panel">
      <h2>Research gates</h2>
      <dl className="mi-levels">
        <div><dt>Scientific validation</dt><dd>Parent parity and independent conventions pending</dd></div>
        <div><dt>Research enrollment</dt><dd>Blocked</dd></div>
        <div><dt>Genuine feature coverage</dt><dd>Unavailable</dd></div>
        <div><dt>Execution evidence</dt><dd>Unavailable · qualified quotes, costs and margin required</dd></div>
        <div><dt>Operational source</dt><dd>Authorized local interface unavailable</dd></div>
      </dl>
      <p>Dashboard EMA9/21, ATR14, candle VWAP and the 15-minute opening range are descriptive. Scientific features use separate identities and versioned provenance.</p>
      <Link href="/">Open descriptive market view</Link>
    </section>
    <section className="ft-panel mi-panel">
      <h2>Eight parent strategies</h2>
      <div className="ft-table-wrap"><table>
        <thead><tr><th>Parent</th><th>Feature evidence required</th><th>Current feature availability</th><th>Outstanding acceptance dependency</th></tr></thead>
        <tbody>{parents.map(parent=><tr key={parent.id}><th scope="row">{parent.name}</th><td>{parent.features}</td>
          <td>{science.features.some(row=>row.parent===parent.id)?"Synthetic envelope example":"Unavailable in Product"}</td>
          <td>{parent.dependency}</td></tr>)}</tbody>
      </table></div>
    </section>
    <div className="mi-primary">
      <section className="ft-panel mi-panel">
        <h2>Scientific feature fixture</h2>
        <dl className="mi-levels">
          <div><dt>Exact fixture contract</dt><dd style={{overflowWrap:"anywhere"}}>{featureFixture.contract.id}</dd></div>
          <div><dt>Coverage</dt><dd>One synthetic contract · 5m feature family</dd></div>
          <div><dt>Fixture cutoff UTC</dt><dd>{utc(fixtureCutoff)}</dd></div>
          <div><dt>Readiness</dt><dd>{science.state} · enrollment blocked</dd></div>
        </dl>
        <details><summary>Fixture provenance</summary>
          <p>{featureFixture.schema} · {featureFixture.provenance.engineVersion} · {featureFixture.provenance.calendarVersion}</p>
          <p style={{overflowWrap:"anywhere"}}>Input digest {featureFixture.provenance.inputSha256}</p>
          {science.features.map(feature=><p key={feature.id}>{feature.id} = {feature.decimal} · {feature.operatorVersion} · {feature.inputIds.join(", ")}</p>)}
        </details>
        <p className="ft-muted">Partial, missing, invalid or unresolved windows are excluded from scientific eligibility. Genuine coverage and exclusions await the accepted expected-grid and revision evidence.</p>
      </section>
      <section className="ft-panel mi-panel">
        <h2>Quarantine audit · Synthetic example</h2>
        <p>{rejected.features.length} eligible features in the repeated-identity fixture</p>
        <ul>{rejected.quarantine.map((entry,index)=><li key={index}>
          {entry.scope} · {entry.id??"unidentified"} · {entry.reason}
          {entry.visibleIndex===undefined?"":` · visible row ${entry.visibleIndex+1}`}
        </li>)}</ul>
        <p className="ft-muted">Fixture contract metadata is synthetic. Genuine integration requires a versioned, independently accepted MCX contract specification.</p>
      </section>
      <section className="ft-panel mi-panel">
        <h2>Operational visibility · Synthetic example</h2>
        <dl className="mi-levels">
          <div><dt>Collector version</dt><dd>{operations?.collectorVersion??"Unavailable"}</dd></div>
          <div><dt>Last verified fixture observation UTC</dt><dd>{operations?.observation?utc(operations.observation.eventMs):"Unavailable"}</dd></div>
          <div><dt>Freshness at fixture cutoff</dt><dd>{operations?.freshness??"Unavailable"}</dd></div>
          <div><dt>Connection and recovery</dt><dd>{operations?operations.connection+" · "+operations.recovery:"Unavailable"}</dd></div>
          <div><dt>Missing / unresolved intervals</dt><dd>{operations?operations.missing+" / "+operations.unresolved:"Unavailable"}</dd></div>
          <div><dt>Source-clock rejections</dt><dd>{operations?.sourceClockRejections??"Unavailable"}</dd></div>
        </dl>
        {operations?.quarantine.map((row,index)=><p key={index}>Observation withheld · {row.reason}</p>)}
        <p className="ft-muted">Supervised local collector state is unavailable in this interface.</p>
      </section>
    </div>
    <section className="ft-panel mi-panel">
      <h2>Navigator · Quant assessments</h2>
      <p>{navigator.status} · HOLD, REDUCE, PROTECT and EXIT</p>
      <p>{navigator.reason}. Manual paper trading remains available.</p>
      <Link href="/navigator">Open manual paper journal</Link>
    </section>
  </main>;
}
