"use client";
import {useEffect,useRef} from "react";
import type {MarketBar as Bar} from "@/lib/terminal-market";
const price=(value:number)=>new Intl.NumberFormat("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
const formatDay=(value:string)=>new Intl.DateTimeFormat("en-IN",{day:"2-digit",month:"short",timeZone:"UTC"}).format(new Date(value));
export default function CandleChart({bars, average, active, setActive, formatLabel=formatDay, overlayLabel="SMA 20", slotMs}: {bars: Bar[]; average: (number|null)[]; active: number | null; setActive: (i:number|null)=>void; formatLabel?:(value:string)=>string; overlayLabel?:string;slotMs?:number}) {
  const slots=bars.map((bar,i)=>slotMs?(Date.parse(bar[0])-Date.parse(bars[0][0]))/slotMs:i);
  const span=(slots.at(-1)??0)+1;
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
      const step=(right-left)/span;
      const volume=Math.max(...bars.map(bar=>bar[5]),1);
      ctx.font="11px ui-monospace, monospace";
      for(let i=0;i<=4;i++){
        const level=min+(max-min)*i/4;
        ctx.strokeStyle="#263549";ctx.beginPath();ctx.moveTo(left,y(level));ctx.lineTo(right,y(level));ctx.stroke();
        ctx.fillStyle="#9aaec6";ctx.fillText(price(level),right+8,y(level)+4);
      }
      ctx.strokeStyle="#263549";ctx.beginPath();ctx.moveTo(left,height-30);ctx.lineTo(right,height-30);ctx.stroke();
      bars.forEach(([date,open,peak,trough,close,lots],i)=>{
        const x=left+step*(slots[i]+.5), body=Math.min(10,Math.max(2,step*.59));
        const color=close>=open?"#36CBA1":"#F16F79";
        ctx.strokeStyle=color;ctx.fillStyle=color;
        ctx.beginPath();ctx.moveTo(x,y(peak));ctx.lineTo(x,y(trough));ctx.stroke();
        ctx.fillRect(x-body/2,Math.min(y(open),y(close)),body,Math.max(1,Math.abs(y(open)-y(close))));
        ctx.globalAlpha=.42;const volumeHeight=lots/volume*40;
        ctx.fillRect(x-body/2,height-31-volumeHeight,body,volumeHeight);ctx.globalAlpha=1;
        const stride=Math.ceil(bars.length/(width<450?3:6));
        if(i%stride===0){
          ctx.fillStyle="#9aaec6";ctx.fillText(formatLabel(date),Math.min(x,right-42),height-9);
        }
        if(i===active){
          ctx.strokeStyle="#E9B85E";ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(x,top);ctx.lineTo(x,height-30);ctx.stroke();ctx.setLineDash([]);
        }
      });
      ctx.strokeStyle="#E9B85E";ctx.lineWidth=1.4;
      let started=false;
      ctx.beginPath();
      average.forEach((value,i)=>{
        if(value===null){started=false;return;}
        const x=left+step*(slots[i]+.5);
        if(started)ctx.lineTo(x,y(value));else ctx.moveTo(x,y(value));
        started=true;
      });
      ctx.stroke();
    }
    const resize=new ResizeObserver(draw);resize.observe(element);draw();
    return ()=>resize.disconnect();
  },[bars,average,active,formatLabel,slotMs]);
  return <canvas ref={canvas} className="ft-chart-canvas" tabIndex={0}
    aria-label={`Candlestick and volume chart with ${overlayLabel}. Use arrow keys to inspect candles.`}
    onPointerMove={event=>{
      const rect=event.currentTarget.getBoundingClientRect();
      const fraction=(event.clientX-rect.left-10)/Math.max(1,rect.width-70);
      const target=fraction*span-.5;
      let nearest=0;
      for(let i=1;i<slots.length;i++)if(Math.abs(slots[i]-target)<Math.abs(slots[nearest]-target))nearest=i;
      setActive(nearest);
    }} onPointerLeave={()=>setActive(null)}
    onKeyDown={event=>{
      if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
      event.preventDefault();
      setActive(Math.max(0,Math.min(bars.length-1,(active??bars.length-1)+(event.key==="ArrowLeft"?-1:1))));
    }} />;
}
