import {indicators} from "./indicators";
import type {readIntraday} from "./flight-intraday";
import type {MarketBar} from "./terminal-market";

export type Timeframe="1m"|"5m"|"10m"|"15m"|"1h"|"1D";
export type IntradaySeries=Awaited<ReturnType<typeof readIntraday>>[number];
export type PriceBar=MarketBar;
const minuteMs=60000;
export const sessionDay=(ms:number)=>new Date(ms+19800000).toISOString().slice(0,10);

export type ReviewedSession={archiveStart:number;archiveEnd:number;reviewedOpen:number|null};

export function intradayBars(series:IntradaySeries|undefined,timeframe:Exclude<Timeframe,"1D">,session?:ReviewedSession,alignFiveToOpen=false):PriceBar[]{
  if(!series)return [];
  const fromFive=timeframe==="5m"&&(!alignFiveToOpen||session?.reviewedOpen==null);
  const minutes={"1m":1,"5m":5,"10m":10,"15m":15,"1h":60}[timeframe];
  const step=fromFive?300:60;
  const states=fromFive?series.fiveMinuteStates:series.minuteStates;
  if(!states.length)return [];
  const anchor=fromFive||timeframe==="1m"?states[0].start:session?.reviewedOpen;
  if(anchor==null)return [];
  const width=minutes*60;
  const start=anchor+Math.max(0,Math.ceil((states[0].start-anchor)/width))*width;
  const end=states[states.length-1].start+step;
  const byTime=new Map((fromFive?series.bars5m:series.bars1m).map(bar=>[bar.start,bar]));
  const result:PriceBar[]=[];
  for(let first=start;first+width<=end;first+=width){
    const window=Array.from({length:width/step},(_,offset)=>byTime.get(first+offset*step));
    if(!window.every(bar=>bar!==undefined))continue;
    const numeric=window.flatMap(bar=>[bar.open,bar.high,bar.low,bar.close,bar.volume]);
    if(numeric.some(n=>n===null||!Number.isFinite(n)))continue;
    const volume=window.reduce((sum,bar)=>sum+bar.volume!,0);
    if(!Number.isSafeInteger(volume))continue;
    result.push([new Date(first*1000).toISOString(),window[0].open!,
      Math.max(...window.map(bar=>bar.high!)),Math.min(...window.map(bar=>bar.low!)),window[window.length-1].close!,volume]);
  }
  return result;
}

export function openingRange(series:IntradaySeries|undefined,session?:ReviewedSession){
  const start=session?.reviewedOpen;
  if(start==null)return null;
  const first=intradayBars(series,"15m",session)[0];
  return first&&Date.parse(first[0])===start*1000?{high:first[2],low:first[3]}:null;
}

export function intradayStatus(series:IntradaySeries|undefined,session?:ReviewedSession){
  if(!series)return [];
  const status=[series.recovery==="COMPLETE_THROUGH_CUTOFF"?"Complete through cutoff":`Incomplete archive · ${series.recovery.replaceAll("_"," ").toLowerCase()}`];
  if(session?.reviewedOpen==null)status.push("Session opening unverified");
  else if(session.archiveStart>session.reviewedOpen)status.push("Archive starts after session opening");
  if(session&&series.cutoffMs<session.archiveEnd*1000)status.push("Archive window still in progress");
  if(series.state==="STALE"||series.priceState==="STALE")status.push("Snapshot stale");
  else if(series.priceState!=="OBSERVED")status.push("Snapshot price unavailable");
  return status;
}

export function technicalView(bars:PriceBar[],timeframe:Timeframe){
  const width=timeframe==="1D"?null:{"1m":1,"5m":5,"10m":10,"15m":15,"1h":60}[timeframe]*minuteMs;
  let start=0;
  const segmentOffsets=bars.map((bar,i)=>{
    if(width!==null&&i>0&&Date.parse(bar[0])-Date.parse(bars[i-1][0])!==width)start=i;
    return i-start;
  });
  const ranges=segmentOffsets.flatMap((offset,i)=>offset===0?[i]:[]);
  const rowsWithIndicators=ranges.flatMap((from,index)=>{
    let gain=0,loss=0;
    return indicators(bars.slice(from,ranges[index+1]??bars.length).map(([time,open,high,low,close,volume])=>({
      time:timeframe==="1D"?time+"T00:00:00Z":time,open,high,low,close,volume,
    }))).map((row,j)=>{
      const i=from+j;
      if(j>0){
        const change=bars[i][4]-bars[i-1][4];
        gain=j<=14?gain+Math.max(change,0):(gain*13+14*Math.max(change,0))/14;
        loss=j<=14?loss+Math.max(-change,0):(loss*13+14*Math.max(-change,0))/14;
      }
      return {...row,ema21:j>=20?row.ema21:null,vwap:timeframe==="1D"?null:row.vwap,
        rsi:j<14?null:loss===0?gain===0?50:100:100-100/(1+gain/loss)};
    });
  });
  const latest=bars.at(-1), prior=bars.at(-2);
  const sample=latest?bars.slice(Math.max(bars.length-11,bars.length-1-segmentOffsets.at(-1)!),-1):[];
  const support=sample.length===10?Math.min(...sample.map(bar=>bar[3])):null;
  const resistance=sample.length===10?Math.max(...sample.map(bar=>bar[2])):null;
  const action=!latest||support===null||resistance===null?"Insufficient structure":
    latest[4]>resistance?"Breakout above prior range":latest[4]<support?"Breakdown below prior range":
    latest[2]>resistance&&latest[3]<support?"Two-sided rejection":
    latest[2]>resistance?"Bearish rejection at resistance":latest[3]<support?"Bullish rejection at support":"Inside prior range";
  const older=latest?bars.slice(Math.max(bars.length-21,bars.length-1-segmentOffsets.at(-1)!),-1):[];
  const scenarios=latest&&support!==null&&resistance!==null&&support<resistance?[
    {side:"Bullish",entry:resistance,stop:latest[3],target:Math.max(...older.map(bar=>bar[2]))},
    {side:"Bearish",entry:support,stop:latest[2],target:Math.min(...older.map(bar=>bar[3]))},
  ].map(row=>{
    const direction=row.side==="Bullish"?1:-1;
    const reward=(row.target-row.entry)*direction,risk=(row.entry-row.stop)*direction;
    const excursion=(latest[4]-row.entry)*direction;
    const zoneEnd=excursion>0?row.entry+direction*excursion/2:null;
    return {...row,zoneEnd,target:older.length===20&&reward>0?row.target:null,stop:risk>0?row.stop:null,
      ratio:older.length===20&&risk>0&&reward>0?reward/risk:null};
  }):[];
  return {rows:rowsWithIndicators,latest,prior,action,support,resistance,scenarios};
}

export function expirySeasonality(contracts:readonly {expiry:string;bars:PriceBar[]}[],expiry:string){
  const month=expiry.slice(5,7);
  return contracts.filter(c=>c.expiry.slice(5,7)===month&&c.expiry<expiry&&c.bars.length>=2).map(c=>{
    const first=c.bars[0], last=c.bars[c.bars.length-1];
    return {expiry:c.expiry,start:first[0],end:last[0],returnPct:(last[4]/first[4]-1)*100};
  });
}

export function monthlyArchiveReturns(bars:PriceBar[]){
  const months=new Map<string,PriceBar[]>();
  for(const bar of bars){
    const month=bar[0].slice(0,7);
    const group=months.get(month)??[];
    group.push(bar);
    months.set(month,group);
  }
  return [...months].flatMap(([month,group])=>group.length<2?[]:[{
    month,observations:group.length,returnPct:(group[group.length-1][4]/group[0][4]-1)*100,
  }]);
}
