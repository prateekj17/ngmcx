export function manualPosition(input:{
  side:"LONG"|"SHORT"; product:"STANDARD"|"MINI"; lots:number; entry:number;
  mark:number; stressMark:number; slippage:number; fees:number;
}){
  const {side,product,lots,entry,mark,stressMark,slippage,fees}=input;
  if((side!=="LONG"&&side!=="SHORT")||(product!=="STANDARD"&&product!=="MINI")||
    !Number.isSafeInteger(lots)||lots<1||!Number.isFinite(entry)||entry<=0)return null;
  const units=lots*(product==="STANDARD"?1250:250);
  const notional=entry*units;
  if(!Number.isSafeInteger(units)||!Number.isFinite(notional))return null;
  const direction=side==="LONG"?1:-1;
  const pnl=(price:number)=>Number.isFinite(price)&&price>0&&Number.isFinite((price-entry)*units)
    ?direction*(price-entry)*units:null;
  const stressPnl=pnl(stressMark);
  const costs=Number.isFinite(slippage)&&slippage>=0&&Number.isFinite(fees)&&fees>=0?slippage*units+fees:null;
  const loss=stressPnl!==null&&costs!==null?Math.max(0,costs-stressPnl):null;
  return {units,entryNotional:notional,signedEntryNotional:direction*notional,grossMarkPnl:pnl(mark),
    stressLoss:Number.isFinite(loss)?loss:null};
}
