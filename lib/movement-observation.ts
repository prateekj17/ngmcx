import type {PriceBar} from "./market-intelligence";

// The latest uninterrupted close path only. Direction is observed from its endpoints.
export function describeMovement(bars:PriceBar[],minutes:number){
  if(!Number.isSafeInteger(minutes)||minutes<1||bars.length<2)return null;
  const step=minutes*60000;
  let start=bars.length-1;
  while(start>0&&Date.parse(bars[start][0])-Date.parse(bars[start-1][0])===step)start--;
  const path=bars.slice(start);
  if(path.length<2||path.some(bar=>!Number.isFinite(bar[4])||bar[4]<=0))return null;
  const displacement=path[path.length-1][4]-path[0][4];
  const durationMinutes=(path.length-1)*minutes;
  const sign=Math.sign(displacement);
  let extreme=sign*path[0][4], trough=0, depth=0, recoveredAt:number|null=null;
  if(sign!==0)for(let i=1;i<path.length;i++){
    const price=sign*path[i][4];
    if(price>=extreme){
      if(depth>0&&recoveredAt===null)recoveredAt=i;
      extreme=price;
    }else if(extreme-price>depth){
      depth=extreme-price;
      trough=i;
      recoveredAt=null;
    }
  }
  return {from:path[0][0],through:path[path.length-1][0],displacement,durationMinutes,
    velocity:displacement/durationMinutes,pullbackDepth:sign===0?null:depth,
    recoveryMinutes:recoveredAt===null?null:(recoveredAt-trough)*minutes};
}
