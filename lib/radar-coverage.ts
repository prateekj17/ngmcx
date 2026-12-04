import type {IntradaySeries,ReviewedSession} from "./market-intelligence";
export const coverageFrames=[1,5,10,15,60] as const;

export function radarCoverage(series:IntradaySeries,session:ReviewedSession|undefined,minutes:typeof coverageFrames[number]){
  const opening=session?.reviewedOpen;
  const genuine=series.mode==="UPSTOX_HISTORICAL"&&series.source==="UPSTOX_STAGING";
  const synthetic=series.mode==="SYNTHETIC"&&series.source==="SYNTHETIC";
  if((!genuine&&!synthetic)||series.interfaceVersion!=="frr04.1"||
    !session||opening==null||!Number.isSafeInteger(opening)||opening%60||opening>session.archiveStart||
    !Number.isSafeInteger(series.cutoffMs))return null;
  const width=minutes*60;
  const start=opening+Math.ceil((session.archiveStart-opening)/width)*width;
  const end=Math.min(session.archiveEnd,Math.floor(series.cutoffMs/1000));
  const states=new Map(series.minuteStates.map(row=>[row.start,row.state]));
  const bars=new Map(series.bars1m.map(row=>[row.start,row]));
  const counts={complete:0,unresolved:0,missing:0,invalid:0,zeroVolume:0};
  for(let first=start;first+width<=end;first+=width){
    const expected=Array.from({length:minutes},(_,i)=>first+i*60);
    if(expected.some(time=>states.get(time)==="ORDER_UNRESOLVED")){counts.unresolved++;continue;}
    if(expected.some(time=>states.get(time)==="INVALID")){counts.invalid++;continue;}
    const rows=expected.map(time=>bars.get(time));
    if(!rows.every((row,i)=>row&&states.get(expected[i])==="OBSERVED"&&row.eventMs===expected[i]*1000&&
      row.availabilityMs>=row.eventMs+60000&&row.receiptMs>=row.availabilityMs&&row.receiptMs<=series.cutoffMs&&
      /^(0|[1-9]\d*)$/.test(row.exact?.volume??""))){counts.missing++;continue;}
    counts.complete++;
    if(rows.every(row=>row?.exact.volume==="0"))counts.zeroVolume++;
  }
  return counts;
}
