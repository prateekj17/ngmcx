export type PaperContract={product:"NATURALGAS"|"NATGASMINI";expiry:string};
export type PaperAssessment={origin:"MANUAL";version:"manual-v1";state:"INTACT"|"WEAKENING"|"PROTECT"|"INVALID";reason:string};
type EventBase={id:string;positionId:string;at:number};
type OriginalPaperEvent=EventBase&(
  {kind:"ENTRY";contract:PaperContract;side:"LONG"|"SHORT";lots:number;price:string;costPerLot:string|null}|
  {kind:"EXIT";lots:number;price:string;costPerLot:string|null}|
  {kind:"ASSESS";assessment:PaperAssessment});

export type PaperCorrection=EventBase&{kind:"CORRECT";targetId:string;supersedes:string;
  lots:number;price:string;costPerLot:string|null;reason:string};
export type PaperEvent=OriginalPaperEvent|PaperCorrection;

type Position={
  id:string;contract:PaperContract;side:"LONG"|"SHORT";remaining:number;
  entry:string;entryCostPerLot:string|null;realizedGross:string;realizedNet:string|null;
  assessment?:PaperAssessment;
};

const factor=BigInt(100000000);
const units={NATURALGAS:1250,NATGASMINI:250};
function scaled(value:string,allowZero=false){
  if(typeof value!=="string"||!/^\d{1,12}(\.\d{1,8})?$/.test(value))throw Error("Use a decimal with at most 8 fractional digits");
  const [whole,decimal=""]=value.split(".");
  const amount=BigInt(whole)*factor+BigInt(decimal.padEnd(8,"0"));
  if(!allowZero&&amount===BigInt(0))throw Error("Price must be positive");
  return amount;
}
function decimal(amount:bigint){
  const negative=amount<BigInt(0);
  const absolute=negative?-amount:amount;
  const fraction=(absolute%factor).toString().padStart(8,"0").replace(/0+$/,"");
  return (negative?"-":"")+(absolute/factor).toString()+(fraction?"."+fraction:"");
}
function validExpiry(value:string){
  return /^\d{4}-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().startsWith(value);
}

export function replayPaper(events:PaperEvent[]){
  if(!Array.isArray(events))throw Error("Expected a paper event array");
  const accepted:PaperEvent[]=[];
  const identities=new Map<string,string>();
  const effective=new Map<string,OriginalPaperEvent>();
  const heads=new Map<string,string>();
  let previousAt=0;
  for(const event of events){
    if(!event||typeof event.id!=="string"||typeof event.positionId!=="string"||!/^[\w-]{1,100}$/.test(event.id)||!/^[\w-]{1,100}$/.test(event.positionId)||
      !Number.isSafeInteger(event.at)||event.at<=0||event.at>8640000000000000)throw Error("Invalid paper event identity or timestamp");
    const fingerprint=JSON.stringify(event);
    if(identities.has(event.id)){
      if(identities.get(event.id)!==fingerprint)throw Error("Conflicting paper event ID");
      continue;
    }
    if(event.at<previousAt)throw Error("Paper event time is out of order");
    previousAt=event.at;
    if(event.kind==="CORRECT"){
      foldFills(effective.values());
      const target=effective.get(event.targetId);
      if(!target||target.kind==="ASSESS"||target.positionId!==event.positionId)
        throw Error("Invalid correction target");
      if(heads.get(target.id)!==event.supersedes)throw Error("Conflicting correction head");
      if(typeof event.reason!=="string"||!event.reason.trim()||event.reason.length>280)
        throw Error("A correction reason is required");
      effective.set(target.id,{...target,lots:event.lots,price:event.price,costPerLot:event.costPerLot});
      heads.set(target.id,event.id);
      // Reject a correction that makes any earlier fill sequence impossible, even if a later edit could mask it.
      foldFills(effective.values());
    }else{
      effective.set(event.id,event);
      heads.set(event.id,event.id);
    }
    accepted.push(event);
    identities.set(event.id,fingerprint);
  }
  return {positions:foldFills(effective.values()),events:accepted,heads};
}

function foldFills(events:Iterable<OriginalPaperEvent>){
  const positions=new Map<string,Position>();
  for(const event of events){
    if(event.kind==="ENTRY"||event.kind==="EXIT"){
      if(!Number.isSafeInteger(event.lots)||event.lots<1||event.lots>1000000)throw Error("Invalid paper lot count");
      scaled(event.price);
      if(event.costPerLot!==null)scaled(event.costPerLot,true);
    }
    const position=positions.get(event.positionId);
    switch(event.kind){
      case "ENTRY": {
        if(position||!event.contract||
          (event.contract.product!=="NATURALGAS"&&event.contract.product!=="NATGASMINI")||
          !validExpiry(event.contract.expiry)||(event.side!=="LONG"&&event.side!=="SHORT"))throw Error("Invalid paper entry");
        positions.set(event.positionId,{id:event.positionId,contract:event.contract,side:event.side,
          remaining:event.lots,entry:event.price,entryCostPerLot:event.costPerLot,realizedGross:"0",realizedNet:"0"});
        break;
      }
      case "EXIT": {
        if(!position||event.lots>position.remaining)throw Error("Paper exit exceeds open lots");
        const sign=BigInt(position.side==="LONG"?1:-1);
        const gross=sign*(scaled(event.price)-scaled(position.entry))*BigInt(event.lots)*BigInt(units[position.contract.product]);
        const prior=position.realizedGross;
        position.realizedGross=addDecimal(prior,gross);
        position.realizedNet=position.realizedNet===null||position.entryCostPerLot===null||event.costPerLot===null?null:
          addDecimal(position.realizedNet,gross-BigInt(event.lots)*(scaled(position.entryCostPerLot,true)+scaled(event.costPerLot,true)));
        position.remaining-=event.lots;
        break;
      }
      case "ASSESS": {
        const view=event.assessment;
        if(!position?.remaining||!view||view.origin!=="MANUAL"||view.version!=="manual-v1"||
          !["INTACT","WEAKENING","PROTECT","INVALID"].includes(view.state)||
          typeof view.reason!=="string"||!view.reason.trim()||view.reason.length>280)throw Error("Invalid manual assessment");
        position.assessment=view;
        break;
      }
      default: throw Error("Unapproved paper event type");
    }
  }
  return [...positions.values()].map(position=>({...position,
    openNotional:decimal(scaled(position.entry)*BigInt(position.remaining)*BigInt(units[position.contract.product]))}));
}

function addDecimal(previous:string,change:bigint){
  // Accumulated totals can exceed the input price/cost range.
  const negative=previous.startsWith("-");
  const [whole,fraction=""]=(negative?previous.slice(1):previous).split(".");
  return decimal((negative?BigInt(-1):BigInt(1))*(BigInt(whole)*factor+BigInt(fraction.padEnd(8,"0")))+change);
}

export function notificationPreview(events:PaperEvent[],asOf:number){
  const journal=replayPaper(events.filter(event=>event.at<=asOf));
  return journal.events.map(event=>{
    const expiresAt=event.at+15*60000;
    const head=journal.heads.get(event.kind==="CORRECT"?event.targetId:event.id);
    return {id:"paper:"+event.id,positionId:event.positionId,kind:event.kind,at:event.at,expiresAt,
      status:head!==undefined&&head!==event.id?"SUPERSEDED":asOf>=expiresAt?"EXPIRED":"PREVIEW",delivery:"DISABLED",
      message:event.kind==="CORRECT"?"Paper fill correction recorded":event.kind==="ASSESS"?`Manual assessment recorded · ${event.assessment.state}`:event.kind==="ENTRY"?"Simulated entry recorded":"Simulated exit recorded"};
  });
}
