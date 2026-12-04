"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { ChevronDown, Flame, Menu, PanelLeftClose, ShieldCheck } from "lucide-react";
import "./intelligence-terminal.css";
import {previewHome,previewRoutes} from "@/lib/research-preview";

const groups = [
  ["Command Centre", [["360° Dashboard","/"],["Classic Overview","/terminal-overview"],["Flight Readiness","/flight"],["Scientific Readiness","/scientific-readiness"],["Integrated Research","/integrated-research"],["Markets & Contracts","/markets"],["Opportunity Scanner","/opportunity-scanner"],["Paper Navigator","/navigator"]]],
  ["Market Intelligence", [["Market Overview","/intelligence"],["US Weather Intelligence","/weather-intelligence"],["EIA Storage & Inventory","/storage-intelligence"],["Supply & Demand","/supply-demand"],["CFTC Positioning","/positioning"],["Market Events","/market-events"]]],
  ["Quantitative Research", [["Directional Research","/directional-research"],["Strategy Lab","/lab"],["Research Edition","/research-edition"]]],
  ["Risk & Operations", [["Risk & Position Manager","/risk"],["Research Journal","/journal"],["Data Vault & Health","/vault"],["Manual Workspace","/manual-workspace"]]],
] as const;

export default function TerminalLayout({children,isolated=false}:{children:ReactNode;isolated?:boolean}){
  const visibleGroups=isolated?groups.map(([name,items])=>[name,items.filter(([,href])=>previewRoutes.includes(href))] as const)
    .filter(([,items])=>items.length):groups;
  const pathname=usePathname();
  const [collapsed,setCollapsed]=useState(false);
  const [hidden,setHidden]=useState<string[]>([]);
  const [mobilePath,setMobilePath]=useState<string|null>(null);
  const mobileOpen=mobilePath===pathname;
  useEffect(()=>{
    try{
      const saved=JSON.parse(localStorage.getItem("falcon-terminal-navigation")??"{}");
      if(typeof saved.collapsed==="boolean")setCollapsed(saved.collapsed);
      if(Array.isArray(saved.hidden))setHidden(groups.map(([name])=>name).filter(name=>saved.hidden.includes(name)));
    }catch{}
  },[]);
  function persist(nextCollapsed:boolean,nextHidden:string[]){
    try{localStorage.setItem("falcon-terminal-navigation",JSON.stringify({collapsed:nextCollapsed,hidden:nextHidden}));}catch{}
  }

  const activePath=pathname==="/weather"?"/weather-intelligence":pathname==="/storage"?"/storage-intelligence":pathname;
  const activeLabel=groups.flatMap(group=>[...group[1]]).find(([,href])=>href===activePath)?.[0]??"FALCON NG";
  return <div className={`ft-shell ${collapsed?"ft-collapsed":""}`}>
    <aside id="ft-sidebar" className={`ft-sidebar ${mobileOpen?"ft-mobile-open":""}`}>
      <Link className="ft-brand" href={isolated?previewHome:"/"} aria-label="FALCON NG Overview">
        <span className="ft-brand-mark"><Flame size={22} aria-hidden/></span><span className="ft-nav-label"><b>FALCON NG</b><small>INTELLIGENCE TERMINAL</small></span>
      </Link>
      <nav className="ft-nav ft-group-nav" aria-label="Terminal navigation">
        {visibleGroups.map(([name,items],index)=>{
          const open=!hidden.includes(name);
          return <section key={name} className="ft-group">
            <button type="button" className="ft-group-title ft-nav-label" aria-expanded={open}
              aria-controls={`ft-nav-group-${index}`}
              onClick={()=>{const next=open?[...hidden,name]:hidden.filter(item=>item!==name);setHidden(next);persist(collapsed,next);}}>
              {name}<ChevronDown size={13} className={open?"":"ft-chevron-closed"} aria-hidden/>
            </button>
            <div id={`ft-nav-group-${index}`} className={open?"":"ft-group-closed"}>
              {items.map(([label,href])=><Link key={href} href={href} title={label} aria-label={label}
                aria-current={activePath===href?"page":undefined} onClick={()=>setMobilePath(null)}>
                <span className="ft-nav-code" aria-hidden>{label.split(" ").filter(word=>word!=="&").slice(0,2).map(word=>word[0]).join("")}</span>
                <span className="ft-nav-label">{label}</span>
              </Link>)}
            </div>
          </section>;
        })}
      </nav>
      <div className="ft-sidebar-footer">
        <ShieldCheck size={17} aria-hidden/><span className="ft-nav-label">Research only</span>
        <button type="button" className="ft-icon ft-desktop-toggle" aria-label={collapsed?"Expand sidebar":"Collapse sidebar"}
          aria-controls="ft-sidebar" aria-expanded={!collapsed} onClick={()=>{setCollapsed(!collapsed);persist(!collapsed,hidden);}}><PanelLeftClose size={17}/></button>
      </div>
    </aside>
    <div className="ft-main">
      <header className="ft-topbar ft-shared-header">
        <button type="button" className="ft-icon ft-mobile-toggle" aria-label={mobileOpen?"Close navigation":"Open navigation"}
          aria-controls="ft-sidebar" aria-expanded={mobileOpen} onClick={()=>setMobilePath(mobileOpen?null:pathname)}><Menu size={20}/></button>
        <span>{activeLabel}</span>
      </header>
      {children}
    </div>
  </div>;
}
