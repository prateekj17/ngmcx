"use client";

import {useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {ArrowUpRight, BarChart3, RefreshCw, ShieldCheck} from "lucide-react";
import {describeMovement} from "@/lib/movement-observation";
import {ResearchContractSelector,useResearchContract} from "./ResearchContract";
import {coverageFrames,radarCoverage} from "@/lib/radar-coverage";
import CandleChart from "./CandleChart";
import useMarketArchive from "./useMarketArchive";
import {curveOn} from "@/lib/terminal-market";
import {expirySeasonality,intradayBars,intradayStatus,monthlyArchiveReturns,openingRange,sessionDay,technicalView,type IntradaySeries,type ReviewedSession,type Timeframe} from "@/lib/market-intelligence";
import {NO_TRADE,type Factor} from "@/lib/research-decision";
import {shadowAbstentions} from "@/lib/flight-shadow";
import "./market-intelligence.css";

type Intelligence={factors:Factor[];upcoming:{name:string;next:string;source:string}[]};
type Weather={results:{city:string;issuedAt:string;freshness:{status:string};days:{day:string;lowF:number;highF:number;hddDelta:number|null;cddDelta:number|null}[]}[]};
type Intraday={mode:string;contracts:IntradaySeries[];session?:ReviewedSession};

function useFeed<T>(url:string|null,reload:number){
  const [state,setState]=useState<{data:T|null;status:"CHECKING"|"AVAILABLE"|"UNAVAILABLE"}>({data:null,status:"CHECKING"});
  useEffect(()=>{
    if(url===null)return;
    const signal=new AbortController();
    const timeout=setTimeout(()=>signal.abort("timeout"),30000);
    let disposed=false;
    fetch(url,{signal:signal.signal,cache:"no-store"}).then(async response=>{
      if(!response.ok)throw Error("Feed unavailable");
      const data=await response.json() as T;
      if(!disposed)setState({data,status:"AVAILABLE"});
    }).catch(()=>{if(!disposed)setState({data:null,status:"UNAVAILABLE"});})
      .finally(()=>clearTimeout(timeout));
    return ()=>{disposed=true;clearTimeout(timeout);signal.abort();};
  },[url,reload]);
  return state;
}

const value=(n:number|null|undefined)=>n===undefined||n===null||!Number.isFinite(n)?"—":n.toLocaleString("en-IN",{maximumFractionDigits:2});
const label=(s:string)=>s.replaceAll("_"," ").toLowerCase();
const clock=new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dailyLabel=(time:string)=>time.slice(5);
const timeLabel=(time:string)=>clock.format(new Date(time));
const factorLinks:Record<string,string>={"EIA storage":"/storage-intelligence","US weather revisions":"/weather-intelligence",
  "EIA supply and demand":"/supply-demand","CFTC managed money positioning":"/positioning",
  "MCX contract expiry":"/markets","NYMEX futures":"/directional-research","USD/INR reference":"/vault","Henry Hub spot":"/vault"};
const timeframes:Timeframe[]=["1m","5m","10m","15m","1h","1D"];

function MovementReadout({observation}:{observation:ReturnType<typeof describeMovement>}){
  if(!observation)return <p className="ft-muted">Two consecutive completed candles are required.</p>;
  const {from,through,displacement,durationMinutes,velocity,pullbackDepth,recoveryMinutes}=observation;
  return <div><p>{timeLabel(from)}–{timeLabel(through)} IST · contiguous close path</p>
    <p>Displacement {value(displacement)} points · Velocity {value(velocity)} points/min · Duration {durationMinutes} min</p>
    <p>Maximum close-path pullback {value(pullbackDepth)} points · Recovery {recoveryMinutes===null?"unobserved":recoveryMinutes+" min"}</p>
    <p className="ft-muted">Acceleration unavailable. Descriptive close-path metrics. Post-threshold directional pullback classification awaits Quant acceptance.</p></div>;
}

export default function MarketIntelligence({scannerOnly=false}:{scannerOnly?:boolean}){
  const [reload,setReload]=useState(0);
  const [intradayRefresh,setIntradayRefresh]=useState(0);
  useEffect(()=>{
    const timer=setInterval(()=>{
      if(document.visibilityState==="visible")setIntradayRefresh(n=>n+1);
    },60000);
    return ()=>clearInterval(timer);
  },[]);
  const feeds=useFeed<Intelligence>(scannerOnly?null:"/api/intelligence",reload);
  const intraday=useFeed<Intraday>("/api/flight/intraday",reload+intradayRefresh);
  const {archive}=useMarketArchive();
  const weather=useFeed<Weather>(scannerOnly?null:"/api/weather/intelligence",reload);
  const {selection:{product,expiry}}=useResearchContract();
  const [frame,setFrame]=useState<Timeframe>("1D");
  const [overlay,setOverlay]=useState("EMA 21");
  const [range,setRange]=useState(30);
  const [active,setActive]=useState<number|null>(null);
  const [watchlist,setWatchlist]=useState<string[]>([]);
  const [horizon,setHorizon]=useState<"Intraday"|"Positional">("Intraday");
  const isDaily=frame==="1D";
  const daily=archive.contracts.filter(c=>c.symbol===product);
  const intradayByExpiry=new Map<string,IntradaySeries>();
  const ambiguousExpiries=new Set<string>();
  for(const series of intraday.data?.contracts??[]){
    const [,symbol,epoch]=series.contract.split(":");
    if(symbol!==product||!/^\d{13}$/.test(epoch))continue;
    const day=sessionDay(Number(epoch));
    if(intradayByExpiry.has(day))ambiguousExpiries.add(day);
    intradayByExpiry.set(day,series);
  }
  for(const day of ambiguousExpiries)intradayByExpiry.delete(day);
  const expiries=[...new Set([...daily.map(c=>c.expiry),...intradayByExpiry.keys()])].sort();
  const selected=expiry??undefined;
  const contract=daily.find(c=>c.expiry===selected);
  const series=selected?intradayByExpiry.get(selected):undefined;
  const review=intraday.data?.session;
  const bars=useMemo(()=>frame==="1D"?contract?.bars??[]:intradayBars(series,frame,review,true),[frame,contract,series,review]);
  const view=useMemo(()=>technicalView(bars,frame),[bars,frame]);
  const visible=useMemo(()=>bars.slice(-range),[bars,range]);
  const average=useMemo(()=>view.rows.slice(-range).map(row=>overlay==="EMA 21"?row.ema21:overlay==="VWAP proxy"&&!isDaily?row.vwap:null),[view.rows,range,overlay,isDaily]);
  const inspected=visible[active??visible.length-1]??view.latest;
  const latest=view.latest, prior=view.prior, metrics=view.rows.at(-1);
  const change=latest&&prior?(latest[4]/prior[4]-1)*100:null;
  const session=latest?(isDaily?latest[0]:sessionDay(Date.parse(latest[0]))):null;
  const referenceDay=!isDaily&&series&&review?sessionDay(review.archiveStart*1000):session??contract?.bars.at(-1)?.[0];
  const previousDay=referenceDay?contract?.bars.filter(bar=>bar[0]<referenceDay).at(-1):undefined;
  const opening=openingRange(series,review);
  const curve=curveOn(archive.contracts,product,archive.through);
  const seasonal=selected?expirySeasonality(daily,selected):[];
  const monthly=monthlyArchiveReturns(contract?.bars??[]);
  const factors=feeds.data?.factors??[];
  const event=feeds.data?.upcoming[0];
  const driverEvidence=factors.filter(factor=>factor.asOf&&
    ["US weather revisions","EIA storage","USD/INR reference"].includes(factor.label)&&
    !["UNAVAILABLE","INVALID","STALE"].includes(factor.status));
  const scannerExpiry=selected;
  const scannerSeries=series;
  const scannerBars=horizon==="Intraday"?intradayBars(scannerSeries,"15m",review):contract?.bars??[];
  const scannerView=technicalView(scannerBars,horizon==="Intraday"?"15m":"1D");
  const movement=isDaily?null:describeMovement(bars,frame==="1h"?60:Number(frame.slice(0,-1)));
  const radar=intraday.data?.contracts??[];
  const confirmations=(["1m","5m","10m","15m","1h"] as const).map(interval=>({
    interval,bar:intradayBars(series,interval,review,true).at(-1),
  }));
  const weekly=new Map<string,{first:number;last:number;bars:number}>();
  for(const [date,,,,close] of contract?.bars??[]){
    const monday=new Date(date+"T00:00:00Z");
    monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));
    const key=monday.toISOString().slice(0,10);
    const previous=weekly.get(key);
    weekly.set(key,{first:previous?.first??close,last:close,bars:(previous?.bars??0)+1});
  }
  const scannerGate=shadowAbstentions().find(row=>row.horizon===horizon);
  const source=isDaily?`MCX bhavcopy · ${archive.origin==="DATABASE"?"database archive":"snapshot archive"}`:
    series?.source==="SYNTHETIC"?"Synthetic fixture · research only":
    series?.source==="UPSTOX_STAGING"?"Upstox staging archive":intraday.status==="AVAILABLE"?"Intraday archive unavailable for selected contract":`Intraday archive ${label(intraday.status)}`;

  const scanner=<section className="ft-panel mi-panel" id="scanner">
    <div className="mi-panel-head"><h2>Opportunity research</h2><span className="ft-tag caution">Unqualified</span></div>
    <div className="mi-controls">
      <div className="ft-segments" role="group" aria-label="Research horizon">
        {(["Intraday","Positional"] as const).map(item=><button key={item} aria-pressed={horizon===item} onClick={()=>{setHorizon(item);}}>{item}</button>)}
      </div>
    </div>
    <p>{horizon==="Intraday"?"15-minute structure": "Daily structure"} · {scannerExpiry??"Expiry unavailable"} · {horizon==="Intraday"?(scannerSeries?.source==="SYNTHETIC"?"Synthetic":scannerSeries?"Staging archive":"Unavailable"):"MCX archive"}{scannerView.latest&&` · ${scannerView.latest[0]}`}</p>
    {scannerView.scenarios.length?<div className="ft-table-wrap"><table><thead><tr>{["Scenario","Entry threshold / retest zone","Invalidation","Observed target","Gross reward:risk"].map(item=><th key={item}>{item}</th>)}</tr></thead>
      <tbody>{scannerView.scenarios.map(s=><tr key={s.side}><th>{s.side}</th><td>Close {s.side==="Bullish"?"above":"below"} ₹{value(s.entry)}{s.zoneEnd!==null&&<><br/>Retest ₹{value(Math.min(s.entry,s.zoneEnd))}–{value(Math.max(s.entry,s.zoneEnd))}</>}</td>
        <td>{value(s.stop)}</td><td>{value(s.target)}</td><td>{s.ratio===null?"—":`${value(s.ratio)}:1`}</td></tr>)}</tbody></table></div>:
      <p className="ft-muted">Insufficient consecutive observations to form conditional levels.</p>}
    <p className="ft-muted">Research thresholds use the prior 10 bars, invalidation uses the latest bar, and targets use the prior 20-bar range when it extends beyond entry. After a close outside the range, the retest zone spans the threshold to halfway toward that close. Gross reward:risk uses the threshold and excludes costs and slippage.</p>
    {horizon==="Intraday"&&scannerSeries&&<p className="ft-muted">{intradayStatus(scannerSeries,review).join(" · ")}</p>}
    <p>Qualification requires {scannerGate?.required.toLowerCase()}.</p>
    {scannerOnly&&<p className="ft-muted">Swing research requires independent prospective validation and reviewed execution evidence.</p>}
    <Link className="ft-inline-link" href="/directional-research">Directional research <ArrowUpRight size={14}/></Link>
  </section>;

  return <main className="ft-content mi-dashboard">
    <header className="ft-hero mi-hero">
      <div><h1>{scannerOnly?"Opportunity Scanner":"360° Market Intelligence"}</h1><p className="ft-muted">MCX natural gas · Contract evidence and market drivers</p></div>
      <div className="ft-decision" role="status"><ShieldCheck size={19}/><div><small>RESEARCH DECISION</small><strong>{NO_TRADE}</strong></div></div>
    </header>
    <div className="mi-controls">
      <ResearchContractSelector expiries={expiries} onChange={()=>setActive(null)}/>
      <button className="ft-icon" type="button" title="Refresh evidence" aria-label="Refresh evidence" onClick={()=>setReload(reload+1)}><RefreshCw size={16}/></button>
    </div>
    <section className="ft-panel mi-panel">
      <h2>Guardian · Capital protection</h2>
      <p>Research only. Sizing and recommendations are disabled while execution evidence and independent qualification are unresolved.</p>
      <Link href="/risk">Risk controls</Link> · <Link href="/navigator">Paper Navigator</Link>
    </section>
    <section className="ft-panel mi-panel">
      <h2>Radar · Four-contract coverage</h2><p className="ft-muted">Refreshes each minute while this view is visible. Cutoff and source status describe the evidence.</p>
      {!radar.length?<p>Intraday evidence {label(intraday.status)}. Waiting for an accepted four-contract feed.</p>:
      <div className="ft-table-wrap"><table><thead><tr><th>Exact instrument</th><th>Source</th><th>Cutoff UTC</th><th>Coverage</th><th>Latest completed 1m lots</th><th>Candle counts</th><th>Watch</th></tr></thead>
      <tbody>{radar.map(item=><tr key={item.contract}><th>{item.contract}</th><td>{label(item.source)}</td>
        <td>{new Date(item.cutoffMs).toISOString()}</td><td>{intradayStatus(item,review).join(" · ")}</td><td>{value(item.bars1m.at(-1)?.volume)}</td>
        <td><details><summary>By timeframe</summary><ul>{coverageFrames.map(minutes=>{
          const counts=radarCoverage(item,review,minutes);
          return <li key={minutes}>{minutes}m · {counts?
            `Complete ${counts.complete} · Unresolved ${counts.unresolved} · Missing ${counts.missing} · Invalid ${counts.invalid} · Zero volume ${counts.zeroVolume}`:"Unavailable"}</li>;
        })}</ul></details></td>
        <td><button type="button" aria-pressed={watchlist.includes(item.contract)} onClick={()=>setWatchlist(current=>
          current.includes(item.contract)?current.filter(id=>id!==item.contract):[...current,item.contract])}>Watch</button></td></tr>)}</tbody></table></div>}
      <p className="ft-muted">Counts cover elapsed, reviewed-session-aligned windows within the archive. Unresolved takes precedence over invalid or missing. Zero-volume counts are a subset of complete candles. Spread, depth, fill probability and liquidity require separate evidence.</p>
    </section>
    {scannerOnly?<>{scanner}<section className="ft-panel mi-panel"><h2>Radar · Directional observations</h2>
      {horizon==="Intraday"?<MovementReadout observation={describeMovement(scannerBars,15)}/>:<p>Daily scenarios are shown above.</p>}</section></>:<>
      <div className="mi-metrics">
        {[
          ["Latest eligible close",latest?`₹${value(latest[4])}`:"—",session??"No eligible candles"],
          ["Bar change",change===null?"—":`${change>0?"+":""}${value(change)}%`,"Versus prior available bar"],
          ["Volume",value(latest?.[5]),metrics?.relativeVolume==null?"Relative volume unavailable":`${value(metrics.relativeVolume)}× prior 20-bar mean`],
          ["Market structure",view.action,source],
        ].map(([name,reading,detail])=><section key={name} className="ft-panel mi-metric"><h2>{name}</h2><strong>{reading}</strong><small>{detail}</small></section>)}
      </div>
      <div className="mi-primary">
        <section className="ft-panel mi-panel mi-chart">
          <div className="mi-panel-head"><h2><BarChart3 size={18}/> Price action</h2>
            <div className="ft-segments" role="group" aria-label="Timeframe">{timeframes.map(item=><button key={item} aria-pressed={frame===item}
              onClick={()=>{setFrame(item);setActive(null);if(item==="1D"&&overlay==="VWAP proxy")setOverlay("EMA 21");}}>{item}</button>)}</div>
          </div>
          <div className="mi-controls">
            <label>Overlay <select value={overlay} onChange={e=>setOverlay(e.target.value)}>
              <option>EMA 21</option>{!isDaily&&<option>VWAP proxy</option>}<option>None</option>
            </select></label>
            <label>Bars <select value={range} onChange={e=>{setRange(Number(e.target.value));setActive(null);}}>{[14,30,60,120].map(n=><option key={n}>{n}</option>)}</select></label>
          </div>
          {inspected&&<div className="ft-ohlc"><span>{isDaily?inspected[0]:`${timeLabel(inspected[0])} IST`}</span>
            {["O","H","L","C","Vol"].map((key,i)=><span key={key}>{key} <b>{value(inspected[i+1] as number)}</b></span>)}</div>}
          {visible.length?<CandleChart bars={visible} average={average} active={active} setActive={setActive} formatLabel={isDaily?dailyLabel:timeLabel} overlayLabel={overlay}/>:<p className="mi-empty">No complete {frame} candles for this contract. {source}.</p>}
          <div className="mi-indicators"><span>EMA 21 <b>{value(metrics?.ema21)}</b></span><span>RSI 14 <b>{value(metrics?.rsi)}</b></span>
            <span>ATR 14 <b>{value(metrics?.atr14)}</b></span><span>VWAP proxy <b>{value(metrics?.vwap)}</b></span></div>
          {!isDaily&&<section><h3>Precision · Descriptive movement</h3><MovementReadout observation={movement}/>
            <details><summary>Completed-bar comparisons</summary><ul>{confirmations.map(({interval,bar})=>
              <li key={interval}>{interval} · {bar?`${timeLabel(bar[0])} IST open · ${value(bar[4]-bar[1])} points open to close`:"unavailable"}</li>)}</ul>
              <p className="ft-muted">Readings share a cutoff. A missing or incomplete bar contributes no comparison.</p>
            </details></section>}
          <p className="ft-muted">{source}. {!isDaily&&series&&intradayStatus(series,review).join(" · ")} {isDaily?"VWAP requires intraday observations.":"VWAP is typical price weighted by bar volume within each contiguous segment. Higher timeframes require a reviewed session opening and every constituent minute."}</p>
          {!!visible.length&&<details className="ft-bars"><summary>View chart data</summary><div className="ft-table-wrap"><table><thead><tr>{["Time","Open","High","Low","Close","Volume"].map(x=><th key={x}>{x}</th>)}</tr></thead>
            <tbody>{visible.map(([time,...ohlcv])=><tr key={time}><th>{isDaily?time:timeLabel(time)+" IST"}</th>{ohlcv.map((n,i)=><td key={i}>{value(n)}</td>)}</tr>)}</tbody></table></div></details>}
        </section>
        <section className="ft-panel mi-panel">
          <h2>Key levels</h2>
          <dl className="mi-levels">{[
            ["Support · prior 10 bars",view.support],["Resistance · prior 10 bars",view.resistance],
            ["Prior archived session high",previousDay?.[2]],["Prior archived session low",previousDay?.[3]],["Prior archived session close",previousDay?.[4]],
            ["Opening 15-minute high",opening?.high],["Opening 15-minute low",opening?.low],
          ].map(([key,n])=><div key={key}><dt>{key}</dt><dd>{value(n as number|undefined)}</dd></div>)}</dl>
          {previousDay&&<p className="ft-muted">Prior session reference · {previousDay[0]}</p>}
          {series&&<p className="ft-muted">{opening&&review?.reviewedOpen!=null?`Opening range · ${timeLabel(new Date(review.reviewedOpen*1000).toISOString())} IST · ${series.source==="SYNTHETIC"?"Synthetic":"Staging"}`:
            review?.reviewedOpen==null?"Opening range unavailable · session opening unverified":"Opening range unavailable · first 15 minutes incomplete"}</p>}
          <p className="ft-muted">OI confirmation unavailable. No qualified exchange-timed OI input.</p>
        </section>
      </div>
      <section className="ft-panel mi-panel">
        <h2>Market interpretation</h2><div className="mi-interpretation">
          <article><h3>{!isDaily&&series?.source==="SYNTHETIC"?"Synthetic fixture observations":"Observed facts"}</h3><p>{latest?`Selected bar · ${session} · ₹${value(latest[4])} close · ${value(latest[5])} lots.`:"Contract observations are unavailable for this view."}</p>
            <p>{event?`Next published event · ${event.name} · ${new Date(event.next).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST`:"No verified upcoming release in the feed."}</p></article>
          <article><h3>Analytical interpretation</h3><p>{view.action}. {metrics?.relativeVolume==null?"Volume comparison unavailable.":metrics.relativeVolume>1?"Volume exceeded its trailing mean.":"Volume did not exceed its trailing mean."}</p>
            <p>Weather revisions can shift demand expectations, storage measures the inventory buffer, and USD/INR affects INR translation. Price attribution remains unqualified across these observation dates.</p>
            {!!driverEvidence.length&&<ul>{driverEvidence.map(factor=><li key={factor.label}>{factor.label} · {factor.asOf} · {factor.detail}</li>)}</ul>}</article>
          <article><h3>Research hypotheses and risks</h3><p>{view.resistance!==null&&view.support!==null?`Sustained closes above ₹${value(view.resistance)} or below ₹${value(view.support)} would challenge the previous range.`:"Wait for a complete structure sample."}</p>
            <p>Check expiry, data freshness, event timing, liquidity, slippage and margin before judging any scenario.</p></article>
        </div>
      </section>
      <div className="mi-primary">
        <section className="ft-panel mi-panel"><div className="mi-panel-head"><h2>Futures curve and spreads</h2><Link href="/markets">Contracts <ArrowUpRight size={13}/></Link></div>
          <p className="ft-muted">Same-session archive · {archive.through} · INR/MMBtu</p>
          {curve.length?<div className="ft-table-wrap"><table><thead><tr><th>Expiry</th><th>Close</th><th>Spread vs nearest</th><th>Volume</th></tr></thead><tbody>
            {curve.map((point,i)=><tr key={point.expiry}><th>{point.expiry}</th><td>{value(point.close)}</td><td>{i?value(point.close-curve[0].close):"Base"}</td><td>{value(point.volume)}</td></tr>)}</tbody></table></div>:
            <p className="ft-muted">Same-session curve unavailable for this product.</p>}
        </section>
        <section className="ft-panel mi-panel"><div className="mi-panel-head"><h2>Historical patterns and seasonality</h2><Link href="/directional-research">Research <ArrowUpRight size={13}/></Link></div>
          {weekly.size>0&&<details><summary>Weekly archive observations</summary>
            <p className="ft-muted">Observed bars by Monday-start week. Coverage may be partial.</p>
            <ul>{[...weekly].slice(-6).reverse().map(([week,summary])=><li key={week}>
              {week} · {summary.bars} bar(s) · {summary.bars>1?value((summary.last/summary.first-1)*100)+"% close to close":"change unavailable"}
            </li>)}</ul></details>}
          {!!monthly.length&&<><p className="ft-muted">Selected contract · first-to-last observed close by calendar month</p>
            <ul>{monthly.map(item=><li key={item.month}>{item.month} · {value(item.returnPct)}% · {item.observations} bars</li>)}</ul></>}
          <p className="ft-muted">Earlier same-expiry-month contracts · first to last available archive close · descriptive sample</p>
          {seasonal.length?<ul>{seasonal.map(item=><li key={item.expiry}>{item.expiry} · {item.start} to {item.end} · {value(item.returnPct)}%</li>)}</ul>:
            <p className="ft-muted">Comparable prior expiry-month observations unavailable in this archive.</p>}
        </section>
      </div>
      <section className="mi-drivers"><div className="mi-panel-head"><h2>Market drivers</h2><Link href="/vault">Source health <ArrowUpRight size={13}/></Link></div>
        <div className="mi-factor-grid">
          <article className="ft-panel mi-panel"><h3>Corresponding-expiry Henry Hub</h3><span className="ft-tag caution">Qualification pending</span>
            <p>Awaiting a verified settlement-reference mapping and contract-level price archive for {selected??"the selected expiry"}.</p><Link href="/directional-research">Expiry mapping research <ArrowUpRight size={13}/></Link></article>
          {factors.length?factors.map((factor,i)=><article className="ft-panel mi-panel" key={factor.label+i}>
            <h3>{factor.label}</h3><small className="ft-muted">{label(factor.status)}{factor.asOf&&` · ${factor.asOf}`}</small><p>{factor.detail}</p>
            {factorLinks[factor.label]&&<Link href={factorLinks[factor.label]}>Open source module <ArrowUpRight size={13}/></Link>}
          </article>):<article className="ft-panel mi-panel"><h3>Source coverage</h3><p>Weather, EIA storage, production and LNG demand, CFTC positioning, and USD/INR · {label(feeds.status)}.</p><Link href="/vault">Open Data Vault</Link></article>}
        </div>
      </section>
      <section className="ft-panel mi-panel"><div className="mi-panel-head"><h2>US forecast and revisions</h2><Link href="/weather-intelligence">Weather detail <ArrowUpRight size={13}/></Link></div>
        {weather.data?.results.length?<div className="ft-table-wrap"><table><thead><tr>{["City","Valid date","Low / high °F","HDD change","CDD change","Forecast issue"].map(x=><th key={x}>{x}</th>)}</tr></thead>
          <tbody>{weather.data.results.slice(0,8).flatMap(city=>city.days.slice(0,2).map(day=><tr key={city.city+day.day}>
            <th>{city.city}</th><td>{day.day}</td><td>{value(day.lowF)} / {value(day.highF)}</td><td>{value(day.hddDelta)}</td><td>{value(day.cddDelta)}</td>
            <td>{city.issuedAt} · {label(city.freshness.status)}</td></tr>))}</tbody></table></div>:<p className="ft-muted">Matched forecast vintages · {label(weather.status)}.</p>}
      </section>
      {scanner}
    </>}
  </main>;
}
