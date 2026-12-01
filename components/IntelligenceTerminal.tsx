"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, ArrowDownRight, ArrowUpRight, BarChart3, CalendarDays, ChevronDown, Database,
  FlaskConical, Flame, Gauge, Layers, Menu, PanelLeftClose, RefreshCw, ShieldCheck, SlidersHorizontal,
} from "lucide-react";
import snapshot from "@/lib/terminal-snapshot.json";
import { NO_TRADE, type Factor } from "@/lib/research-decision";
import "./intelligence-terminal.css";

type Bar = [day: string, open: number, high: number, low: number, close: number, volume: number];
type Intelligence = {asOf: string; factors: Factor[]; databaseStatus: string;
  upcoming: {name: string; next: string; source: string}[]};
const formatPrice = new Intl.NumberFormat("en-IN", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const formatNumber = new Intl.NumberFormat("en-IN");
const month = new Intl.DateTimeFormat("en-IN", {month: "short", year: "numeric", timeZone:"UTC"});
const day = new Intl.DateTimeFormat("en-IN", {day: "2-digit", month: "short", timeZone:"UTC"});
const formatDay = (value: string) => day.format(new Date(value));
const price = (value: number) => formatPrice.format(value);
const nav = [
  {label:"Overview", href:"/", icon:Gauge}, {label:"Market intelligence",href:"/intelligence",icon:Activity},
  {label:"Market events",href:"/market-events",icon:CalendarDays}, {label:"Directional research",href:"/directional-research",icon:BarChart3},
  {label:"Strategy lab",href:"/lab",icon:FlaskConical}, {label:"Research edition",href:"/research-edition",icon:Layers},
  {label:"Data vault",href:"/vault",icon:Database}, {label:"Manual workspace",href:"/manual-workspace",icon:SlidersHorizontal},
];
const sourceLinks: Record<string,string> = {
  "US weather revisions":"/weather-intelligence", "EIA storage":"/storage-intelligence",
  "EIA supply and demand":"/supply-demand", "CFTC managed money positioning":"/intelligence",
};
const absent = new Set(["UNAVAILABLE","INVALID","NOT_CONFIGURED","CONNECTION_FAILED","QUALIFICATION_PENDING","AWAITING_INGESTION"]);
const statusLabel = (status: string) => status.replaceAll("_"," ").toLowerCase();
const statusClass = (status: string) => absent.has(status) ? "neutral" : status === "OK" ? "good" : "caution";

function CandleChart({bars, average, active, setActive}: {bars: Bar[]; average: (number|null)[]; active: number | null; setActive: (i:number|null)=>void}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const element = canvas.current;
    if (!element || !bars.length) return;
    function draw() {
      const c = canvas.current;
      if (!c) return;
      const {width,height}=c.getBoundingClientRect();
      if(width<100||height<100)return;
      const ratio=window.devicePixelRatio||1;
      c.width=Math.round(width*ratio); c.height=Math.round(height*ratio);
      const ctx=c.getContext("2d");
      if(!ctx)return;
      ctx.scale(ratio,ratio);
      const left=10, right=width-60, top=18, floor=height-82;
      const values=average.filter((value):value is number=>value!==null);
      const low=Math.min(...bars.map(bar=>bar[3]),...values),high=Math.max(...bars.map(bar=>bar[2]),...values);
      const pad=Math.max((high-low)*.13, 0.5), min=low-pad, max=high+pad;
      const y=(value:number)=>floor-(value-min)/(max-min)*(floor-top);
      const step=(right-left)/bars.length;
      const volume=Math.max(...bars.map(bar=>bar[5]),1);
      ctx.font="11px ui-monospace, monospace";
      for(let i=0;i<=4;i++){
        const level=min+(max-min)*i/4;
        ctx.strokeStyle="#263549";ctx.beginPath();ctx.moveTo(left,y(level));ctx.lineTo(right,y(level));ctx.stroke();
        ctx.fillStyle="#9aaec6";ctx.fillText(price(level),right+8,y(level)+4);
      }
      ctx.strokeStyle="#263549";ctx.beginPath();ctx.moveTo(left,height-30);ctx.lineTo(right,height-30);ctx.stroke();
      bars.forEach(([date,open,peak,trough,close,lots],i)=>{
        const x=left+step*(i+.5), body=Math.min(10,Math.max(2,step*.59));
        const color=close>=open?"#36CBA1":"#F16F79";
        ctx.strokeStyle=color;ctx.fillStyle=color;
        ctx.beginPath();ctx.moveTo(x,y(peak));ctx.lineTo(x,y(trough));ctx.stroke();
        ctx.fillRect(x-body/2,Math.min(y(open),y(close)),body,Math.max(1,Math.abs(y(open)-y(close))));
        ctx.globalAlpha=.42;const volumeHeight=lots/volume*40;
        ctx.fillRect(x-body/2,height-31-volumeHeight,body,volumeHeight);ctx.globalAlpha=1;
        const stride=Math.ceil(bars.length/(width<450?3:6));
        if(i%stride===0){
          ctx.fillStyle="#9aaec6";ctx.fillText(formatDay(date),Math.min(x,right-42),height-9);
        }
        if(i===active){
          ctx.strokeStyle="#E9B85E";ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,height-30);ctx.stroke();ctx.setLineDash([]);
        }
      });
      ctx.strokeStyle="#E9B85E";ctx.lineWidth=1.4;
      let started=false;
      ctx.beginPath();
      average.forEach((value,i)=>{
        if(value===null)return;
        const x=left+step*(i+.5);
        if(started)ctx.lineTo(x,y(value));else ctx.moveTo(x,y(value));
        started=true;
      });
      ctx.stroke();
    }
    const resize=new ResizeObserver(draw);resize.observe(element);draw();
    return ()=>resize.disconnect();
  },[bars,average,active]);
  return <canvas ref={canvas} className="ft-chart-canvas" tabIndex={0}
    aria-label="Archived daily candlestick and volume chart. Use arrow keys to inspect sessions."
    onPointerMove={event=>{
      const rect=event.currentTarget.getBoundingClientRect();
      const fraction=(event.clientX-rect.left-10)/Math.max(1,rect.width-70);
      setActive(Math.max(0,Math.min(bars.length-1,Math.floor(fraction*bars.length))));
    }} onPointerLeave={()=>setActive(null)}
    onKeyDown={event=>{
      if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
      event.preventDefault();
      setActive(Math.max(0,Math.min(bars.length-1,(active??bars.length-1)+(event.key==="ArrowLeft"?-1:1))));
    }} />;
}

export default function IntelligenceTerminal() {
  const [collapsed,setCollapsed]=useState(false);
  const [mobileOpen,setMobileOpen]=useState(false);
  const [product,setProduct]=useState("NATURALGAS");
  const [expiry,setExpiry]=useState(snapshot.contracts.find(c=>c.symbol==="NATURALGAS")?.expiry??"");
  const [range,setRange]=useState(30);
  const [showAverage,setShowAverage]=useState(true);
  const [active,setActive]=useState<number|null>(null);
  const [data,setData]=useState<Intelligence|null>(null);
  const [failed,setFailed]=useState(false);
  const [loading,setLoading]=useState(true);
  const [attempt,setAttempt]=useState(0);

  useEffect(()=>{
    const controller=new AbortController();
    const timeout=window.setTimeout(()=>controller.abort(),26_000);
    let disposed=false;
    fetch("/api/intelligence",{signal:controller.signal,cache:"no-store"})
      .then(async response=>{
        if(!response.ok)throw Error("Intelligence unavailable");
        const result=await response.json() as Intelligence;
        if(!Array.isArray(result.factors)||!Array.isArray(result.upcoming))throw Error("Intelligence unavailable");
        if(!disposed){setData(result);setFailed(false);}
      })
      .catch(()=>{if(!disposed)setFailed(true);})
      .finally(()=>{window.clearTimeout(timeout);if(!disposed)setLoading(false);});
    return ()=>{disposed=true;window.clearTimeout(timeout);controller.abort();};
  },[attempt]);

  const contracts=snapshot.contracts.filter(contract=>contract.symbol===product);
  const contract=contracts.find(item=>item.expiry===expiry)??contracts[0];
  const bars=useMemo(()=>(contract?.bars??[]) as Bar[],[contract]);
  const visible=useMemo(()=>bars.slice(-range),[bars,range]);
  const averages=useMemo(()=>bars.map((_,i)=>i<19?null:
    bars.slice(i-19,i+1).reduce((sum,bar)=>sum+bar[4],0)/20),[bars]);
  const chartAverage=useMemo(()=>showAverage?averages.slice(-range):[],[averages,range,showAverage]);
  const last=bars.at(-1), prior=bars.at(-2);
  const inspected=visible[active??visible.length-1];
  const change=prior&&last?100*(last[4]/prior[4]-1):null;
  const high=visible.length?Math.max(...visible.map(bar=>bar[2])):null;
  const low=visible.length?Math.min(...visible.map(bar=>bar[3])):null;
  const factors=data?.factors??[];
  const keyFactors=["EIA storage","US weather revisions","CFTC managed money positioning"];
  const refreshed=data?new Date(data.asOf).toLocaleString("en-IN",{timeZone:"Asia/Kolkata",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" IST":null;

  return <div className={`ft-shell ${collapsed?"ft-collapsed":""}`}>
    <aside id="ft-sidebar" className={`ft-sidebar ${mobileOpen?"ft-mobile-open":""}`}>
      <Link className="ft-brand" href="/" aria-label="FALCON NG Overview">
        <span className="ft-brand-mark"><Flame size={22}/></span><span className="ft-nav-label"><b>FALCON NG</b><small>INTELLIGENCE TERMINAL</small></span>
      </Link>
      <nav aria-label="Terminal navigation" className="ft-nav">
        {nav.map(({icon:Icon,href,label})=><Link key={href} href={href} title={label} aria-label={label} aria-current={href==="/"?"page":undefined}>
          <Icon size={17} aria-hidden/><span className="ft-nav-label">{label}</span>
        </Link>)}
      </nav>
      <div className="ft-sidebar-footer">
        <ShieldCheck size={17} aria-hidden/><span className="ft-nav-label">Research only</span>
        <button type="button" className="ft-icon ft-desktop-toggle" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"} aria-controls="ft-sidebar" aria-expanded={!collapsed} onClick={()=>setCollapsed(!collapsed)}><PanelLeftClose size={17}/></button>
      </div>
    </aside>
    <main className="ft-main">
      <div className="ft-topbar">
        <button type="button" className="ft-icon ft-mobile-toggle" aria-label={mobileOpen?"Close navigation":"Open navigation"} aria-controls="ft-sidebar" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(!mobileOpen)}><Menu size={20}/></button>
        <div><span className="ft-top-section">Markets</span><span className="ft-top-separator">/</span><span>Natural gas</span></div>
        <div className="ft-top-actions">
          <span className={`ft-tag ${statusClass(data?.databaseStatus??"UNAVAILABLE")}`}><span className="ft-dot"/>{loading?"Checking sources":failed?"Refresh unavailable":data?.databaseStatus==="OK"?"Vault reachable":"Vault unavailable"}</span>
          <button type="button" className="ft-icon" title="Refresh sources" aria-label="Refresh sources" disabled={loading} onClick={()=>{setLoading(true);setAttempt(attempt+1);}}><RefreshCw size={16}/></button>
        </div>
      </div>
      <div className="ft-content">
        <header className="ft-hero">
          <div><p className="ft-kicker">MCX COMMODITY RESEARCH</p><h1>Natural Gas Terminal</h1><p className="ft-muted">Contract history, market evidence and research qualification</p></div>
          <div className="ft-decision" role="status"><ShieldCheck size={19} aria-hidden/><div><small>RESEARCH DECISION</small><strong>{NO_TRADE}</strong></div></div>
        </header>

        <div className="ft-selectors">
          <label>Product<span><select aria-label="Product" value={product} onChange={event=>{const value=event.target.value;setProduct(value);setExpiry(snapshot.contracts.find(c=>c.symbol===value)?.expiry??"");setActive(null);}}>
            <option value="NATURALGAS">Natural Gas</option><option value="NATGASMINI">Natural Gas Mini</option>
          </select><ChevronDown size={14} aria-hidden/></span></label>
          <label>Contract expiry<span><select aria-label="Contract expiry" value={contract?.expiry??""} onChange={event=>{setExpiry(event.target.value);setActive(null);}}>
            {contracts.map(item=><option key={item.expiry} value={item.expiry}>{month.format(new Date(item.expiry))} · {formatDay(item.expiry)}</option>)}
          </select><ChevronDown size={14} aria-hidden/></span></label>
          <span className="ft-tag caution">Historical archive · {formatDay(snapshot.through)} {snapshot.through.slice(0,4)}</span>
        </div>

        <div className="ft-stats">
          {[
            {label:"Archived close",value:last?`₹${price(last[4])}`:"—",sub:last?`${formatDay(last[0])} ${last[0].slice(0,4)} · INR/MMBtu`:"Contract history unavailable"},
            {label:"Close-to-close change",value:change===null?"—":`${change>0?"+":""}${change.toFixed(2)}%`,
              sub:prior?`vs ${formatDay(prior[0])} · prior archived bar`:"Prior archived bar unavailable",tone:change===null||change===0?"":change>0?"up":"down"},
            {label:"Archived volume",value:last?formatNumber.format(last[5]):"—",sub:"Lots on the latest archived bar"},
            {label:"Selected range",value:low===null||high===null?"—":`${price(low)} – ${price(high)}`,sub:`${visible.length} archived sessions · INR/MMBtu`},
          ].map(stat=><section className="ft-panel ft-stat" key={stat.label}><h2>{stat.label}</h2><strong className={stat.tone||undefined}>{stat.value}</strong><p>{stat.sub}</p></section>)}
        </div>

        <div className="ft-primary">
          <section className="ft-panel ft-market">
            <div className="ft-panel-heading"><div><p className="ft-kicker">{product}</p><h2>Contract price history</h2></div>
              <div className="ft-segments" role="group" aria-label="Chart sessions">
                {[14,30,60].map(value=><button type="button" aria-pressed={value===range} key={value} onClick={()=>{setRange(value);setActive(null);}}>{value}</button>)}
              </div>
            </div>
            {inspected?<div className="ft-ohlc" aria-live="off"><span>{formatDay(inspected[0])}</span>
              {[["O",1],["H",2],["L",3],["C",4]].map(([label,index])=><span key={label}>{label} <b>{price(Number(inspected[Number(index)]))}</b></span>)}
              <span>Vol <b>{formatNumber.format(inspected[5])}</b></span>
            </div>:null}
            {visible.length?<CandleChart bars={visible} average={chartAverage} active={active} setActive={setActive}/>:<p className="ft-empty">No archived bars for this contract.</p>}
            <div className="ft-chart-footer"><span><span className="ft-dot"/>Daily OHLC and volume</span><label className="ft-average"><input type="checkbox" checked={showAverage} onChange={event=>setShowAverage(event.target.checked)}/>
              SMA 20{typeof averages.at(-1)==="number"?` · ${price(averages.at(-1)!)}`:" · insufficient bars"}
            </label><span>MCX bhavcopy · archived</span></div>
            {!!visible.length&&<details className="ft-bars"><summary>View chart data</summary><div className="ft-table-wrap"><table><thead><tr>{["Date","Open","High","Low","Close","Lots"].map(label=><th key={label}>{label}</th>)}</tr></thead>
              <tbody>{[...visible].reverse().map(bar=><tr key={bar[0]}><th scope="row">{bar[0]}</th>{bar.slice(1).map((value,i)=><td key={i}>{i===4?formatNumber.format(Number(value)):price(Number(value))}</td>)}</tr>)}</tbody></table></div></details>}
          </section>
          <section className="ft-panel ft-brief">
            <div className="ft-panel-heading"><div><p className="ft-kicker">FUNDAMENTALS</p><h2>Intelligence brief</h2></div><Activity size={17} aria-hidden/></div>
            <div className="ft-brief-list">
              {keyFactors.map(label=>{
                const factor=factors.find(item=>item.label===label);
                return <article key={label}><Link href={sourceLinks[label]}>{label}<ArrowUpRight size={14}/></Link><p>{factor?.detail??(loading?"Checking source…":"Evidence unavailable")}</p>{factor?.asOf&&<small>Observation · {factor.asOf}</small>}</article>;
              })}
            </div>
            <h3>Upcoming release</h3>
            {data?.upcoming[0]?<Link className="ft-event" href="/market-events">{data.upcoming[0].name}<small>{new Date(data.upcoming[0].next).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})} IST</small></Link>
              :<p className="ft-muted">{loading?"Checking calendar…":"No verified upcoming release in the feed."}</p>}
          </section>
        </div>

        <div className="ft-secondary">
          <section className="ft-panel ft-sources">
            <div className="ft-panel-heading"><div><p className="ft-kicker">OPERATIONS</p><h2>Source health & freshness</h2></div><Link href="/vault">Data vault <ArrowUpRight size={14}/></Link></div>
            <p className="ft-source-time">{refreshed?`Last successful check · ${refreshed}`:failed?"Source check unavailable":"Source check pending"}
              {failed?" · Refresh failed":loading?" · Refreshing":""}</p>
            <div className="ft-table-wrap"><table><thead><tr><th>Source</th><th>Status</th><th>Observation</th></tr></thead><tbody>
              <tr><th scope="row">MCX bhavcopy</th><td><span className="ft-tag caution">Archived</span></td><td>{last?.[0]??snapshot.through}</td></tr>
              {factors.map(factor=><tr key={factor.label}><th scope="row">{sourceLinks[factor.label]?<Link href={sourceLinks[factor.label]}>{factor.label}</Link>:factor.label}</th>
                <td><span className={`ft-tag ${statusClass(factor.status)}`}>{statusLabel(factor.status)}</span></td><td>{factor.asOf??"—"}</td></tr>)}
            </tbody></table></div>
            {!factors.length&&<p className="ft-source-time">{loading?"Waiting for connected sources…":"Connected source details unavailable."}</p>}
          </section>
          <section className="ft-panel ft-research">
            <div className="ft-panel-heading"><div><p className="ft-kicker">QUALIFICATION</p><h2>Directional research</h2></div><Link href="/directional-research" aria-label="Open directional research"><ArrowUpRight size={17}/></Link></div>
            <div className="ft-direction"><ArrowUpRight className="up" size={19}/><div><b>Bullish evidence</b><small>LONG qualification pending</small></div></div>
            <div className="ft-direction"><ArrowDownRight className="down" size={19}/><div><b>Bearish evidence</b><small>SHORT qualification pending</small></div></div>
            <p className="ft-muted">Forward validation, dated margins and executable fills remain outstanding.</p>
            <Link className="ft-cta" href="/directional-research">Review directional research <ArrowUpRight size={15}/></Link>
          </section>
        </div>
      </div>
    </main>
  </div>;
}
