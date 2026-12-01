/** Research ledger. Marks are observed settlements and fills are independently supplied. */
export type Contract = {id:string; product:string; expiry:string; units:number; source:string};
export type Fill = {contract:string; price:number; costInr:number; source:string};
export type Position = {id:string; side:1|-1; lots:number; fill:Fill};
export type Session = {
  day:string; source:string;
  marks:Record<string,{price:number; marginPerLotInr:number|null; source:string; marginSource?:string}>;
  actions:(
    {kind:"OPEN"; position:Position}
    | {kind:"CLOSE"; positionId:string; fill:Fill}
    | {kind:"ROLL"; positionId:string; close:Fill; open:Fill}
  )[];
};

function positive(value:number) {return Number.isFinite(value)&&value>0;}
function validDay(day:string) {
  const date=new Date(day);
  return Number.isFinite(date.valueOf())&&date.toISOString().slice(0,10)===day;
}

export function replayExposure(initialCapitalInr:number, contracts:readonly Contract[], sessions:readonly Session[]) {
  if(!positive(initialCapitalInr)) throw Error("Invalid initial capital");
  const specs=new Map(contracts.map(contract=>[contract.id,contract]));
  if(specs.size!==contracts.length||contracts.some(c=>!c.id||!c.product||!c.source.trim()
    ||!validDay(c.expiry)||!positive(c.units))) throw Error("Unverified contract input");

  const active=new Map<string,Position>();
  let realizedInr=0, peak=initialCapitalInr, observedDrawdownInr=0;
  let previousDay="";
  const exceptions:{day:string;positionId:string;contract:string;reason:string}[]=[];
  const realizedByDay:{day:string;positionId:string;contract:string;pnlInr:number;kind:"CLOSE"|"ROLL"}[]=[];

  function contractFor(fill:Fill, day:string) {
    const spec=specs.get(fill.contract);
    if(!spec||!fill.source.trim()||!positive(fill.price)||!Number.isFinite(fill.costInr)
      ||fill.costInr<0||day>=spec.expiry) throw Error("Invalid fill or expiry boundary");
    return spec;
  }

  const equity=sessions.map(session=>{
    const day=session.day;
    if(!validDay(day)||day<=previousDay||!session.source.trim()) throw Error("Invalid session order or source");
    previousDay=day;

    for(const action of session.actions){
      if(action.kind==="OPEN"){
        const position=action.position;
        contractFor(position.fill,day);
        if(!position.id||active.has(position.id)||!Number.isSafeInteger(position.lots)||position.lots<=0
          ||(position.side!==1&&position.side!==-1)) throw Error("Invalid new position");
        active.set(position.id,position);
        realizedInr-=position.fill.costInr;
        continue;
      }

      const position=active.get(action.positionId);
      if(!position) throw Error("Position unavailable to close");
      const fill=action.kind==="ROLL"?action.close:action.fill;
      const closeSpec=contractFor(fill,day);
      if(fill.contract!==position.fill.contract) throw Error("Close contract mismatch");
      if(action.kind==="ROLL"){
        const next=contractFor(action.open,day);
        if(next.product!==closeSpec.product||next.expiry<=closeSpec.expiry) throw Error("Invalid rollover pair");
      }

      const pnlInr=(fill.price-position.fill.price)*position.side*position.lots*closeSpec.units-fill.costInr;
      realizedInr+=pnlInr;
      realizedByDay.push({day,positionId:position.id,contract:fill.contract,pnlInr,kind:action.kind});
      if(action.kind==="ROLL"){
        active.set(position.id,{...position,fill:action.open});
        realizedInr-=action.open.costInr;
      }else{
        active.delete(position.id);
      }
    }

    let unrealizedInr=0, knownMarginInr=0, missingMarks=0, missingMargins=0;
    for(const [id,position] of active){
      const contract=position.fill.contract;
      const spec=specs.get(contract)!;
      const mark=session.marks[contract];
      const valid=day<spec.expiry&&mark&&positive(mark.price)&&mark.source.trim();
      if(!valid){
        missingMarks++;
        exceptions.push({day,positionId:id,contract,reason:day>=spec.expiry?"UNRESOLVED_EXPIRY":"MISSING_MARK"});
      }else{
        unrealizedInr+=(mark.price-position.fill.price)*position.side*position.lots*spec.units;
      }
      if(valid&&typeof mark.marginPerLotInr==="number"&&positive(mark.marginPerLotInr)){
        knownMarginInr+=mark.marginPerLotInr*position.lots;
      }else{
        missingMargins++;
      }
    }

    const equityInr=missingMarks?null:initialCapitalInr+realizedInr+unrealizedInr;
    if(equityInr!==null){
      peak=Math.max(peak,equityInr);
      observedDrawdownInr=Math.max(observedDrawdownInr,peak-equityInr);
    }
    const requiredMarginInr=missingMargins?null:knownMarginInr;
    return {day,equityInr,realizedInr,unrealizedInr:missingMarks?null:unrealizedInr,requiredMarginInr,knownMarginInr,missingMarks,missingMargins,
      marginShortfallInr:equityInr===null||requiredMarginInr===null?null:Math.max(0,requiredMarginInr-equityInr)};
  });

  return {equity,realizedInr,realizedByDay,exceptions,unresolvedPositions:[...active.values()],
    observedDrawdownInr,drawdownCoverage:equity.some(mark=>mark.equityInr===null)?"LOWER_BOUND":"COMPLETE_FOR_SUPPLIED_SESSIONS",
    marginCoverage:equity.some(mark=>mark.missingMargins>0)?"INCOMPLETE":"COMPLETE_FOR_SUPPLIED_SESSIONS"};
}
