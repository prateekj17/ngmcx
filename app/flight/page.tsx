"use client";

import {useEffect,useState} from "react";
import type {FlightSummary} from "@/lib/flight-ledger";
import {NO_TRADE} from "@/lib/research-decision";
import IntradayFlight from "@/components/IntradayFlight";

export default function FlightPage(){
  const [state,setState]=useState<{status:string;mode?:string;contracts?:FlightSummary}>({status:"LOADING"});
  useEffect(()=>{
    const abort=new AbortController();
    fetch("/api/flight",{signal:abort.signal,cache:"no-store"}).then(response=>response.json()).then(setState)
      .catch(()=>{if(!abort.signal.aborted)setState({status:"UNAVAILABLE"})});
    return ()=>abort.abort();
  },[]);
  return <main className="ft-module">
    <h1>Flight Readiness</h1>
    <IntradayFlight/>
    <p>V2.0 Research Edition · {NO_TRADE}</p>
    <section className="ft-panel">
      <h2>Completed MCX daily candles</h2>
      <p role="status">{state.status==="LOADING"?"Checking archive":state.status==="DISABLED"?"Flight data is disabled":
        !state.contracts?"Flight archive unavailable or incomplete":state.mode==="SYNTHETIC"?"SYNTHETIC · Test fixture":
        "UPSTOX HISTORICAL · Completed candles"}</p>
      <p>Live quotes, delay measurement and live freshness are unavailable on this view. Provider candle timestamp and database receipt are shown separately.</p>
      {state.contracts&&<div className="ft-table-scroll"><table><thead><tr>
        {["Product","Slot","Expiry","Session","Open","High","Low","Close","Volume","OI","SMA 20","Range","EWMA σ","95% return band","Provider timestamp","Database receipt"].map(label=><th key={label}>{label}</th>)}
      </tr></thead><tbody>{state.contracts.map(row=><tr key={row.key}>
        <td>{row.product}</td><td>{row.slot}</td><td>{row.expiry}</td><td>{row.day}</td>
        <td>{row.open}</td><td>{row.high}</td><td>{row.low}</td><td>{row.unresolved?"Unresolved revision":row.close}</td><td>{row.volume}</td>
        <td>{row.oi??"Unavailable"}</td><td>{row.sma20?.toFixed(2)??"Insufficient history"}</td><td>{row.sessionRange.toFixed(2)}</td>
        <td>{row.volatility ? `${row.volatility.sigma.toFixed(2)}%` : "Insufficient eligible history"}</td>
        <td>{row.volatility ? `±${row.volatility.band95.toFixed(2)}%` : "Unavailable"}</td>
        <td>{row.observedAt}</td><td>{row.receivedAt}</td>
      </tr>)}</tbody></table></div>}
    </section>
    <section className="ft-panel">
      <h2>Shadow research</h2>
      <ul>
        <li>Intraday · Awaiting entitled trades and ordered quotes.</li>
        <li>Swing · Historical evidence available in Directional Research. Prospective validation is outstanding.</li>
        <li>Positional · Awaiting synchronized named-expiry Henry Hub and USD/INR evidence.</li>
      </ul>
      <p>EWMA is retrospective research context for same-contract open-to-close return uncertainty. It uses the displayed archive cohort and requires 20 traded sessions. It supplies neither a price target nor position size.</p>
    </section>
  </main>;
}
