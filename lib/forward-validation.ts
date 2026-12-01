import { deterministicEnrollmentEnd } from "./deterministic-paper";
import type { replayStrategyExposure } from "./strategy-exposure";

type Exposure = ReturnType<typeof replayStrategyExposure>;
type PaperRun = {base:Exposure; stressed:Exposure; fundingExceptions?:readonly unknown[]};
type ProtocolEvidence = {
  frozenAt:string; manifestSha256:string; protocolCommit:string; seed:number; initialCapitalInr:number;
};

function lowerBound(increments:readonly number[], seed:number) {
  const blockSize=20;
  const simulations=8192;
  let state=seed>>>0;
  const next=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
  const bootstrap=Array.from({length:simulations},()=>{
    let total=0;
    for(let session=0;session<increments.length;){
      const start=next()%increments.length;
      for(let i=0;i<blockSize&&session<increments.length;i++,session++){
        total+=increments[(start+i)%increments.length];
      }
    }
    return total;
  }).sort((a,b)=>a-b);
  return bootstrap[Math.floor(simulations*0.05/4)];
}

export function validateForward(candidate:PaperRun, benchmark:PaperRun, evidence:ProtocolEvidence) {
  if(!/^[0-9a-f]{64}$/.test(evidence.manifestSha256)
    || evidence.protocolCommit!=="ddb89dbffa21d2bcb5daade2701866959d6d3a4e"
    || !/(?:Z|[+-]\d\d:\d\d)$/.test(evidence.frozenAt)||!Number.isFinite(Date.parse(evidence.frozenAt))
    || !Number.isSafeInteger(evidence.seed)||evidence.seed<0||evidence.seed>0xffffffff
    || !Number.isFinite(evidence.initialCapitalInr)||evidence.initialCapitalInr<=0) throw Error("Invalid frozen protocol metadata");
  if(candidate.base.strategy===benchmark.base.strategy||benchmark.base.strategy!=="always_long"
    ||candidate.base.strategy!==candidate.stressed.strategy||benchmark.base.strategy!==benchmark.stressed.strategy){
    throw Error("Body and benchmark must represent consistent strategies");
  }
  const runs=[candidate.base,candidate.stressed,benchmark.base,benchmark.stressed];
  const days=candidate.base.equity.map(mark=>mark.day);
  if(!days.length||runs.some(run=>run.equity.length!==days.length||run.equity.some((m,i)=>m.day!==days[i]))){
    throw Error("Unaligned replay calendars");
  }
  const first=days[0],last=days[days.length-1];
  if(first<="2026-12-01"||Date.parse(first)<=Date.parse(evidence.frozenAt)) throw Error("Evaluation overlaps frozen or examined history");

  const reasons:string[]=[];
  const enrollmentEnd=deterministicEnrollmentEnd(candidate,benchmark,evidence.initialCapitalInr);
  if(!enrollmentEnd){
    reasons.push("Shared deterministic calendar, capital and execution evidence required");
  }
  if(runs.some(run=>run.unmatchedCandidates>0)||[candidate,benchmark].some(run=>run.fundingExceptions?.length)){
    reasons.push("Unresolved signal disposition or missing/insufficient session funding evidence");
  }
  const anniversary=new Date(first);
  anniversary.setUTCFullYear(anniversary.getUTCFullYear()+1);
  const closes=candidate.base.realizedByDay.filter(fill=>fill.kind==="CLOSE").length;
  if(Date.parse(enrollmentEnd??last)<anniversary.valueOf())reasons.push("Under 12 calendar months");
  if(closes<60)reasons.push("Under 60 completed executions");
  if(runs.some(run=>run.exceptions.length||run.unresolvedPositions.length||
    run.equity.some(mark=>mark.equityInr===null||mark.requiredMarginInr===null||
      mark.marginShortfallInr===null||mark.marginShortfallInr>0))){
    reasons.push("Incomplete exposure evidence or margin shortfall");
  }
  if([candidate.base,candidate.stressed].some(x=>x.observedDrawdownInr>evidence.initialCapitalInr*0.10)){
    reasons.push("Observed drawdown exceeds 10% of starting capital");
  }

  const comparisons = [[candidate.base,benchmark.base],[candidate.stressed,benchmark.stressed]].map(([a,b],i)=>{
    const endingA=a.equity.at(-1)?.equityInr, endingB=b.equity.at(-1)?.equityInr;
    const basis=i===0?"BASE":"STRESSED";
    if(endingA===null||endingB===null||endingA===undefined||endingB===undefined) return {basis,incrementalNetInr:null,lowerBoundInr:null};
    if(endingA<=Math.max(endingB,evidence.initialCapitalInr)) reasons.push(basis+" result does not beat cash and always-long");
    const complete=a.equity.every(m=>m.equityInr!==null)&&b.equity.every(m=>m.equityInr!==null);
    let previous=0;
    const increments=complete?a.equity.map((m,j)=>{
      const difference=m.equityInr!-b.equity[j].equityInr!;
      const increment=difference-previous;
      previous=difference;
      return increment;
    }):[];
    const lower=days.length>=20&&complete?lowerBound(increments,evidence.seed):null;
    if(lower===null||lower<=0)reasons.push(basis+" incremental lower confidence bound is unavailable or nonpositive");
    return {basis,incrementalNetInr:endingA-endingB,lowerBoundInr:lower};
  });
  return {status:reasons.length?"CRITERIA_NOT_MET":"NUMERICAL_CRITERIA_MET_REVIEW_REQUIRED",first,last,closes,comparisons,reasons,
    qualification:"RESEARCH_ONLY",paperExecutionOnly:true};
}
