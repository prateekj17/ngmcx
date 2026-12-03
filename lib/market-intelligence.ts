import {indicators} from "./indicators";
import type {readIntraday} from "./flight-intraday";
import type {MarketBar} from "./terminal-market";

export type Timeframe="5m"|"15m"|"1h"|"1D";
export type IntradaySeries=Awaited<ReturnType<typeof readIntraday>>[number];
export type PriceBar=MarketBar;
const minuteMs=60000;
export const sessionDay=(ms:number)=>new Date(ms+19800000).toISOString().slice(0,10);

export function intradayBars(series:IntradaySeries|undefined,timeframe:Exclude<Timeframe,"1D">):PriceBar[]{
  if(!series?.fiveMinuteStates.length)return [];
  const width={ "5m":1,"15m":3,"1h":12 }[timeframe];
  const start=series.fiveMinuteStates[0].start;
  const byTime=new Map(series.bars5m.map(bar=>[bar.start,bar]));
  const result:PriceBar[]=[];
  for(let i=0;i+width<=series.fiveMinuteStates.length;i+=width){
    const first=start+i*300;
    const window=Array.from({length:width},(_,offset)=>byTime.get(first+offset*300));
    if(!window.every(bar=>bar!==undefined))continue;
    // Use only the reader's lossless decimal round-trip and safe integer number aliases.
    const numeric=window.flatMap(bar=>[bar.open,bar.high,bar.low,bar.close,bar.volume]);
    if(numeric.some(n=>n===null||!Number.isFinite(n)))continue;
    const volume=window.reduce((sum,bar)=>sum+bar.volume!,0);
    if(!Number.isSafeInteger(volume))continue;
    result.push([new Date(first*1000).toISOString(),window[0].open!,
      Math.max(...window.map(bar=>bar.high!)),Math.min(...window.map(bar=>bar.low!)),window[width-1].close!,volume]);
  }
  return result;
}

export function openingRange(series:IntradaySeries|undefined){
  const start=series?.minuteStates[0]?.start;
  if(start===undefined||series?.fiveMinuteStates[0]?.start!==start)return null;
  const first=intradayBars(series,"15m")[0];
  return first&&Date.parse(first[0])===start*1000?{high:first[2],low:first[3]}:null;
}

export function technicalView(bars:PriceBar[],timeframe:Timeframe){
  const width=timeframe==="1D"?null:{"5m":5,"15m":15,"1h":60}[timeframe]*minuteMs;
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
