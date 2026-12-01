"use client";

import { useEffect, useState } from "react";
import { NO_TRADE, type Factor } from "@/lib/research-decision";

type Intelligence = {asOf:string; decision:string; factors:Factor[]; blockers:string[]; calendarStatus:string; databaseStatus:string; factorAgreement:string;
  contracts:{symbol:string;expiry:string;last_observation:string}[];
  upcoming:{name:string;next:string;source:string}[]};

export default function IntelligencePage() {
  const [data,setData] = useState<Intelligence|null>(null);
  const [status,setStatus] = useState("Loading data…");
  useEffect(() => {
    const request = new AbortController();
    fetch("/api/intelligence",{signal:request.signal,cache:"no-store"})
      .then(async response => {
        if (!response.ok) throw new Error("Intelligence unavailable");
        setData(await response.json());
        setStatus("");
      })
      .catch(() => { if (!request.signal.aborted) setStatus("Intelligence unavailable"); });
    return () => request.abort();
  }, []);

  return <main style={{maxWidth:1060,margin:"auto",padding:24}}>
    <nav style={{display:"flex",gap:16,flexWrap:"wrap"}}>
      <a href="/research-edition">Research Edition</a>
      <a href="/">FALCON NG</a><a href="/storage-intelligence">Storage</a>
      <a href="/weather-intelligence">Weather</a><a href="/market-events">Calendar</a>
      <a href="/supply-demand">Supply and demand</a>
    </nav>
    <h1>Market intelligence</h1>
    <p role="status"><strong>{data?.decision??NO_TRADE}</strong></p>
    {status&&<p>{status}</p>}
    {data&&<><p>Retrieved {new Date(data.asOf).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</p>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,260px),1fr))",gap:12}}>
        {data.factors.map(factor=><section key={factor.label} style={{border:"1px solid #475569",padding:16,borderRadius:8}}>
          <h2>{factor.label}</h2><p>{factor.status.replaceAll("_"," ")}{factor.asOf&&` · ${factor.asOf}`}</p><p>{factor.detail}</p>
        </section>)}
      </div>
      <h2>Evidence and system health</h2>
      <p>Database {data.databaseStatus.replaceAll("_"," ").toLowerCase()} · Factor agreement {data.factorAgreement.toLowerCase()}</p>
      <p>Factor cards show their own observation periods. Comparable release-vintage evidence is required for an agreement assessment.</p>
      <h2>Upcoming published events</h2>
      {data.upcoming.length ? <ul>{data.upcoming.map(event=><li key={event.name}>
        {event.name} · {new Date(event.next).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST · <a href={event.source}>Source</a>
      </li>)}</ul> : <p>Awaiting a verified upcoming schedule.</p>}
      <h2>MCX contract archive</h2>
      {data.contracts.length ? <table><thead><tr><th>Contract</th><th>Archive expiry</th><th>Last observation</th></tr></thead>
        <tbody>{data.contracts.map(contract=><tr key={contract.symbol+contract.expiry}><td>{contract.symbol}</td>
          <td>{contract.expiry}</td><td>{contract.last_observation}</td></tr>)}</tbody></table>
        : <p>Archive coverage {data.calendarStatus.toLowerCase()}.</p>}
      <p><a href="/lab">Strategy research</a> · <a href="/vault">Data coverage and system health</a></p>
      <h2>Historical replay quality</h2>
      <p>200 Cycle 2 result rows reproduced. The 27 November official bhavcopy resolved the four missing-bar exceptions.</p>
      <p>The reconciled legacy replay still has 169 expiry-boundary exits and six dataset-end exceptions across strategy-horizon cases.</p>
      <p>Funded replay requires verified fills, marks and margin. Forward qualification status is pending independent evidence.</p>
      <h2>Decision blockers</h2>
      <ul>{data.blockers.map(blocker=><li key={blocker}>{blocker}</li>)}</ul>
    </>}
  </main>;
}
