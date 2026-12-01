import { replayExposure, type Contract, type Session } from "./exposure-replay";
import { runG02, type ResearchBar, type StrategyIntent } from "./g02-research";

export const fixedStrategies = ["volatility_breakout","momentum_20","mean_reversion","winter_long","always_long"] as const;

export function replayStrategyExposure(
  strategy:typeof fixedStrategies[number], rows:readonly ResearchBar[], capitalInr:number,
  contracts:readonly Contract[], sessions:readonly Session[],
) {
  if(!fixedStrategies.includes(strategy)||!sessions.length) throw Error("Invalid strategy or empty calendar");
  const entries = new Map<string,StrategyIntent>();
  const first=sessions[0].day, last=sessions[sessions.length-1].day;
  let previous="";
  const seen=new Set<string>();
  for(const bar of rows){
    const key=bar.symbol+"|"+bar.expiry+"|"+bar.day;
    if(seen.has(key))throw Error("Duplicate strategy observation");
    seen.add(key);
  }
  const sorted=[...rows].filter(row=>row.day<=last)
    .sort((a,b)=>a.day.localeCompare(b.day)||a.symbol.localeCompare(b.symbol)||a.expiry.localeCompare(b.expiry));
  runG02(sorted,[],[],"FIXED_HYPOTHESES","LEGACY",undefined,undefined,intent=>{
    if(intent.strategy===strategy&&intent.horizon===5&&intent.entryDay>=first){
      entries.set(intent.entryDay,intent);
    }
  });
  const specs=new Map(contracts.map(contract=>[contract.id,contract]));
  let openId:string|null=null;
  const positionIds = new Set<string>();
  const consumed=new Set<string>();
  for(const session of sessions){
    if(session.day<=previous) throw Error("Invalid calendar order");
    for(const action of session.actions){
      if(action.kind==="OPEN"){
        const intent=entries.get(session.day);
        const position=action.position;
        const spec=specs.get(position.fill.contract);
        if(openId||consumed.has(session.day)||!intent||intent.signalDay!==previous
          ||!spec||intent.symbol!==spec.product||intent.expiry!==spec.expiry||intent.side!==position.side
          ||positionIds.has(position.id)){
          throw Error("Entry does not align with the preceding session signal and contract");
        }
        positionIds.add(position.id);
        consumed.add(session.day);
        openId=position.id;
      }else{
        if(action.positionId!==openId) throw Error("Action has no matching active strategy position");
        if(action.kind==="CLOSE")openId=null;
      }
    }
    previous=session.day;
  }

  const sourcedSessions=sessions.map(session=>({...session,marks:Object.fromEntries(
    Object.entries(session.marks).map(([id,mark])=>[id,{
      ...mark,marginPerLotInr:mark.marginSource?.trim()?mark.marginPerLotInr:null,
    }]),
  )}));
  const exposure=replayExposure(capitalInr,contracts,sourcedSessions);
  return {strategy, horizon:5, qualification:"RESEARCH_ONLY", evidenceStatus:"MANIFEST_REQUIRES_INDEPENDENT_REVIEW",
    candidateEntries:entries.size, executedEntries:consumed.size, unmatchedCandidates:entries.size-consumed.size,
    ...exposure};
}
