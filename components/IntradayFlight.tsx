"use client";

import {useEffect,useState} from "react";
import type {readIntraday} from "@/lib/flight-intraday";

type Series=Awaited<ReturnType<typeof readIntraday>>;
export default function IntradayFlight(){
  const [snapshot,setSnapshot]=useState<{status:string;mode?:string;contracts?:Series}>({status:"CHECKING"});
  useEffect(()=>{
    const request=new AbortController();
    fetch("/api/flight/intraday",{cache:"no-store",signal:request.signal})
      .then(response=>response.json()).then(setSnapshot)
      .catch(()=>{if(!request.signal.aborted)setSnapshot({status:"UNAVAILABLE"});});
    return ()=>request.abort();
  },[]);
  return <section className="ft-panel"><h2>Intraday collector archive</h2>
    <p role="status">{snapshot.mode==="SYNTHETIC"?"SYNTHETIC · Test fixture":
      snapshot.mode==="UPSTOX_HISTORICAL"?"UPSTOX HISTORICAL · Staging archive":snapshot.status}</p>
    <p>One-minute observations and complete five-minute rollups. Open gaps remain visible. OI and depth lack qualified source clocks.</p>
    {snapshot.contracts&&<div className="ft-table-scroll"><table><thead><tr>
      {["Contract","Snapshot health","Journal recovery","Price state","1m bars","5m bars","Excluded minutes","Last closed 5m","Receipt UTC"].map(label=><th key={label}>{label}</th>)}
    </tr></thead><tbody>{snapshot.contracts.map(row=><tr key={row.contract}>
      <td>{row.contract}</td><td>{row.state}</td><td>{row.recovery}</td><td>{row.priceState}</td><td>{row.bars1m.length}</td>
      <td>{row.bars5m.length}</td><td>{row.gaps.length}</td><td>{row.bars5m.at(-1)?.exact.close??"Unavailable"}</td>
      <td>{row.snapshotReceiptMs===null?"Unavailable":new Date(row.snapshotReceiptMs).toISOString()}</td>
    </tr>)}</tbody></table></div>}
  </section>;
}
