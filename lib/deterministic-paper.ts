import { replayExposure, type Contract, type Session } from "./exposure-replay";
import { runG02, type ResearchBar, type StrategyIntent } from "./g02-research";
import { fixedStrategies } from "./strategy-exposure";

type Plan = Omit<StrategyIntent,"entryDay">&{averageRange:number};
export type FrozenPaperPolicy = {
  frozenAt:string; protocolCommit:string; seed:number; initialCapitalInr:number;
  lots:number; costInrPerLeg:number; capitalSource:string; costSource:string; firstEntryDay:string; lastEntryDay:string; calendarSha256:string;
};
export type PublishedCalendar = {
  source:string; contracts:(Contract&{flatBy:string})[];
  sessions:{day:string; contractIds:string[]}[];
};
export type PublishedEvidence = {
  sessions:{day:string;source:string;quotes:(ResearchBar&{
    contractId:string; mark?:Session["marks"][string];
  })[]}[];
};
type Outcome = {
  signalDay:string; entryDay:string; contractId:string;
  status:"EXECUTED"|"SKIPPED"|"UNRESOLVED"; reason:string; exitDay?:string;
};
type OpenPosition = {
 id:string; side:1|-1; stop:number; target:number; cutoff:string; openIndex:number; outcome:Outcome;
};

const genuineRuns=new WeakMap<object,{policy:string;calendar:string;evidence:string;capital:number;lastEntryDay:string}>();
export function deterministicEnrollmentEnd(candidate:object,benchmark:object,capital:number){
  const a=genuineRuns.get(candidate),b=genuineRuns.get(benchmark);
  return a&&b&&a.policy===b.policy&&a.calendar===b.calendar&&a.evidence===b.evidence&&a.capital===capital?a.lastEntryDay:null;
}
function freezeResult(value:object){
  for(const item of Object.values(value)){
    if(item&&typeof item==="object") freezeResult(item);
  }
  Object.freeze(value);
}
const positive=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n)&&n>0;
const validDay=(s:string)=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
const hasSource=(s:unknown):s is string=>typeof s==="string"&&s.trim().length>0;

function ohlc(row:ResearchBar|undefined) {
  if(!row)return null;
  const {Open:o,High:h,Low:l,Close:c}=row.record;
  return positive(o)&&positive(h)&&positive(l)&&positive(c)&&l<=Math.min(o,c)&&h>=Math.max(o,c)
    &&positive(row.record["Volume(Lots)"])?{o,h,l,c}:null;
}

function exitPrice(position:OpenPosition, bar:NonNullable<ReturnType<typeof ohlc>>, day:string, index:number) {
  const {side,stop,target,cutoff,openIndex}=position;
  if(side*(bar.o-stop)<=0)return {price:bar.o,reason:"STOP_GAP"};
  if(side*(bar.o-target)>=0)return {price:target,reason:"TARGET_GAP_CAPPED"};
  if(side*((side===1?bar.l:bar.h)-stop)<=0)return {price:stop,reason:"STOP_FIRST"};
  if(side*((side===1?bar.h:bar.l)-target)>=0)return {price:target,reason:"TARGET"};
  if(day===cutoff)return {price:bar.c,reason:"PRE_EXPIRY_CLOSE"};
  if(index-openIndex===4)return {price:bar.c,reason:"FIFTH_SESSION_CLOSE"};
  return null;
}

export function replayDeterministicPaper(strategy:typeof fixedStrategies[number], policy:FrozenPaperPolicy,
  calendar:PublishedCalendar, evidence:PublishedEvidence) {
  if(!fixedStrategies.includes(strategy)||!positive(policy.initialCapitalInr)||!Number.isSafeInteger(policy.lots)
    ||policy.lots!==1||!Number.isFinite(2*policy.costInrPerLeg)||policy.costInrPerLeg<0
    ||!validDay(policy.firstEntryDay)||!validDay(policy.lastEntryDay)||policy.firstEntryDay>policy.lastEntryDay
    ||!hasSource(calendar.source)||!hasSource(policy.capitalSource)||!hasSource(policy.costSource)
    ||!/^[0-9a-f]{64}$/.test(policy.calendarSha256))throw Error("Invalid frozen sizing, funding or enrollment policy");
  const days=calendar.sessions.map(session=>session.day);
  const first=days.indexOf(policy.firstEntryDay),end=days.indexOf(policy.lastEntryDay);
  const freeze=Date.parse(policy.frozenAt);
  if(!/(?:Z|[+-]\d\d:\d\d)$/.test(policy.frozenAt)||!Number.isFinite(freeze)
    ||Date.parse(days[first-1])<=freeze||policy.firstEntryDay<="2026-12-01"){
    throw Error("Paper enrollment overlaps freeze or examined history");
  }
  if(first<21||end<first||days.length!==end+5||evidence.sessions.length!==days.length
    ||days.some((day,i)=>!validDay(day)||(i>0&&day<=days[i-1]))){
    throw Error("Incomplete or unordered calendar, warmup or four-session wind-down");
  }
  const contracts=new Map(calendar.contracts.map(c=>[c.id,c]));
  const byProductExpiry=new Map(calendar.contracts.map(c=>[c.product+"|"+c.expiry,c]));
  if(contracts.size!==calendar.contracts.length||byProductExpiry.size!==contracts.size||
    calendar.contracts.some(c=>!hasSource(c.source)||!hasSource(c.id)||!validDay(c.expiry)||!validDay(c.flatBy)||c.flatBy>=c.expiry
      ||(c.flatBy>=days[0]&&c.flatBy<=days.at(-1)!&&
        (!days.includes(c.flatBy)||days.some(day=>c.flatBy<day&&day<c.expiry)))||
      !((c.product==="NATURALGAS"&&c.units===1250)||(c.product==="NATGASMINI"&&c.units===250)))){
    throw Error("Invalid contract identity or frozen multiplier");
  }

  if("actions" in evidence||evidence.sessions.some(session=>"actions" in session||"fills" in session)){
    throw Error("Submitted fills or exits are not accepted by deterministic paper replay");
  }
  const allBars:ResearchBar[]=[];
  const quotesByDay=evidence.sessions.map(({day,source,quotes},i)=>{
    const expected=calendar.sessions[i].contractIds;
    const ids=new Set(quotes.map(row=>row.contractId));
    if(day!==days[i]||!hasSource(source)||!expected.length||new Set(expected).size!==expected.length
      ||ids.size!==quotes.length||ids.size!==expected.length||expected.some(id=>!ids.has(id))){
      throw Error("Missing session or contract evidence");
    }
    const mapping=new Map<string,PublishedEvidence["sessions"][number]["quotes"][number]>();
    for(const row of quotes){
      const contract=contracts.get(row.contractId);
      const volume=row.record["Volume(Lots)"],oi=row.record["Open Interest(Lots)"];
      if(!contract||row.symbol!==contract.product||row.expiry!==contract.expiry||row.day!==day||day>row.expiry||
        typeof volume!=="number"||!Number.isSafeInteger(volume)||volume<0||
        typeof oi!=="number"||!Number.isSafeInteger(oi)||oi<0||(volume>0&&!ohlc(row))){
        throw Error("Invalid market evidence");
      }
      mapping.set(row.contractId,row);
      allBars.push({...row,record:{...row.record,execution_flag:"UNVERIFIED_EXECUTION"}});
    }
    return mapping;
  });

  const plans=new Map<string,Plan>();
  allBars.sort((a,b)=>a.day.localeCompare(b.day)||a.symbol.localeCompare(b.symbol)||a.expiry.localeCompare(b.expiry));
  runG02(allBars,[],[],"FIXED_HYPOTHESES","LEGACY",undefined,undefined,undefined,undefined,plan=>{
    if(plan.strategy===strategy&&plan.horizon===5)plans.set(plan.signalDay,plan);
  });

  const outcomes:Outcome[]=[];
  let active:OpenPosition|null=null;
  const sessions:Session[]=[];
  let blocked=false;
  const marginChecks:{day:string;contractId:string;required:number|null;entry:boolean}[]=[];
  for(let i=first;i<days.length;i++){
    const day=days[i], data=evidence.sessions[i], quotes=quotesByDay[i];
    const actions:Session["actions"]=[];
    const marks:Session["marks"]={};
    const plan=i<=end?plans.get(days[i-1]):undefined;
    if(plan){
      const spec=byProductExpiry.get(plan.symbol+"|"+plan.expiry)!;
      const outcome:Outcome={signalDay:plan.signalDay,entryDay:day,contractId:spec.id,status:"SKIPPED",reason:"POSITION_ALREADY_OPEN"};
      outcomes.push(outcome);
      if(blocked){outcome.status="UNRESOLVED";outcome.reason="PRIOR_EXECUTION_UNRESOLVED";}
      else if(!active){
        if(day>=spec.flatBy){
          outcome.reason="EXPIRY_ENTRY_CUTOFF";
        }else{
          const bar=ohlc(quotes.get(spec.id));
          const stop=bar?bar.o-plan.side*1.5*plan.averageRange:NaN;
          const target=bar?bar.o+plan.side*3*plan.averageRange:NaN;
          if(!bar||!positive(plan.averageRange)||!positive(stop)||!positive(target)){
            outcome.status="UNRESOLVED";outcome.reason="ENTRY_PRICE_OR_RISK_UNAVAILABLE";
          }else{
            outcome.status="UNRESOLVED";outcome.reason="EXIT_PENDING";
            const id=strategy+"|"+plan.signalDay;
            actions.push({kind:"OPEN",position:{id,lots:policy.lots,side:plan.side,
              fill:{contract:spec.id,price:bar.o,costInr:policy.costInrPerLeg,source:data.source}}});
            active={id,side:plan.side,stop,target,cutoff:spec.flatBy,openIndex:i,outcome};
          }
        }
      }
    }
    if(active&&!blocked){
      const spec=contracts.get(active.outcome.contractId)!;
      const quote=quotes.get(spec.id);
      const mark=quote?.mark;
      marginChecks.push({day,contractId:spec.id,entry:active.openIndex===i,required:hasSource(mark?.marginSource)&&positive(mark?.marginPerLotInr)
        ?mark.marginPerLotInr*policy.lots:null});
      const bar=ohlc(quote);
      if(!bar||day>=spec.expiry){
        active.outcome.reason="EXIT_SESSION_EVIDENCE_UNAVAILABLE";blocked=true;
      }else{
        const exit=exitPrice(active,bar,day,i);
        if(exit){
          actions.push({kind:"CLOSE",positionId:active.id,fill:{contract:spec.id,price:exit.price,
            costInr:policy.costInrPerLeg,source:data.source}});
          Object.assign(active.outcome,{status:"EXECUTED",reason:exit.reason,exitDay:day});
          active=null;
        }else if(quote?.mark&&hasSource(quote.mark.source)){
          marks[spec.id]={...quote.mark,marginPerLotInr:hasSource(quote.mark.marginSource)?quote.mark.marginPerLotInr:null};
        }
      }
    }
    sessions.push({day,source:data.source,actions,marks});
  }

  const stress=sessions.map(session=>({...session,actions:session.actions.map(action=>{
    if(action.kind==="OPEN")return {...action,position:{...action.position,
      fill:{...action.position.fill,costInr:2*action.position.fill.costInr}}};
    if(action.kind==="CLOSE")return {...action,fill:{...action.fill,costInr:2*action.fill.costInr}};
    throw Error("Rolls are outside this frozen flat-before-expiry policy");
  })}));
  const reconciled={candidateEntries:outcomes.length,executedEntries:outcomes.filter(x=>x.status==="EXECUTED").length,
    unmatchedCandidates:outcomes.filter(x=>x.status==="UNRESOLVED").length};
  const run=(data:Session[])=>({strategy,horizon:5,qualification:"RESEARCH_ONLY",
    evidenceStatus:"REQUIRES_INDEPENDENT_SOURCE_REVIEW",...reconciled,...replayExposure(policy.initialCapitalInr,calendar.contracts,data)});
  const base=run(sessions),stressed=run(stress);
  const fundingExceptions=marginChecks.filter(check=>[base,stressed].some((result,scenario)=>{
    const dayIndex=days.indexOf(check.day)-first;
    const previous=dayIndex===0?policy.initialCapitalInr:result.equity[dayIndex-1]?.equityInr;
    return check.required===null||previous===null||previous===undefined||previous<check.required+(check.entry?policy.costInrPerLeg*(scenario+1):0);
  }));
  const result={base,stressed,outcomes,fundingExceptions,priceModel:"DAILY_BAR_PAPER_MODEL"};
  freezeResult(result);
  genuineRuns.set(result,{policy:JSON.stringify(policy),calendar:JSON.stringify(calendar),
    evidence:JSON.stringify(evidence),capital:policy.initialCapitalInr,lastEntryDay:policy.lastEntryDay});
  return result;
}
