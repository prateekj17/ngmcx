"use client";

import { useEffect, useState } from "react";
import { NO_TRADE, type Factor } from "@/lib/research-decision";

type Intelligence = {asOf:string; decision:string; factors:Factor[]; blockers:string[]};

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
      <h2>Decision blockers</h2>
      <ul>{data.blockers.map(blocker=><li key={blocker}>{blocker}</li>)}</ul>
    </>}
  </main>;
}
