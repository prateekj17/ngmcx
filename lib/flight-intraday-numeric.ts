// FRR-04 exact price arithmetic uses 18 fractional places and 38 total places.
const PRICE_SCALE=18;
const PRICE_PRECISION=38;
const MAX_MINUTE_VOLUME=BigInt("9223372036854775807");

export function scaledPrice(value:unknown):bigint|null{
  if(typeof value!=="string"||value.length>96)return null;
  const parts=/^(\d+)(?:\.(\d+))?(?:e([+-]?\d{1,3}))?$/i.exec(value);
  if(!parts)return null;
  const [,whole,fraction="",exponent="0"]=parts;
  let digits=(whole+fraction).replace(/^0+/,"");
  if(!digits)return null;
  const remainder=digits.replace(/0+$/,"");
  const shift=PRICE_SCALE+Number(exponent)-fraction.length+digits.length-remainder.length;
  digits=remainder;
  if(shift<0||digits.length+shift>PRICE_PRECISION)return null;
  return BigInt(digits)*BigInt(10)**BigInt(shift);
}

export function numericPrice(value:string):number|null{
  const converted=Number(value);
  const exact=scaledPrice(value);
  return exact!==null&&scaledPrice(String(converted))===exact?converted:null;
}

type ExactCandle={open:string;high:string;low:string;close:string;volume:string};

export function candleValues(exact:ExactCandle){
  const volume=BigInt(exact.volume);
  return {exact,open:numericPrice(exact.open),high:numericPrice(exact.high),
    low:numericPrice(exact.low),close:numericPrice(exact.close),
    volume:volume<=BigInt(Number.MAX_SAFE_INTEGER)?Number(volume):null};
}

export function decodeOhlcv(raw:string){
  if(raw.length>512)return null;
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{return null;}
  if(!Array.isArray(payload)||payload.length!==5||
    !payload.slice(0,4).every(price=>typeof price==="string")||typeof payload[4]!=="number")return null;
  // Recover the original JSON integer token before using it. JSON.parse's number is only used for the type check.
  const volume=/,\s*(0|[1-9]\d{0,18})\s*\]\s*$/.exec(raw)?.[1];
  if(volume===undefined||BigInt(volume)>MAX_MINUTE_VOLUME)return null;
  const [open,high,low,close]=payload as string[];
  const [o,h,l,c]=[open,high,low,close].map(scaledPrice);
  if(o===null||h===null||l===null||c===null||l>o||l>c||h<o||h<c)return null;
  return candleValues({open,high,low,close,volume});
}

export function rollupValues(bars:ExactCandle[]){
  const [first,...rest]=bars;
  let {high,low}=first;
  let volume=BigInt(first.volume);
  for(const bar of rest){
    if(scaledPrice(bar.high)!>scaledPrice(high)!)high=bar.high;
    if(scaledPrice(bar.low)!<scaledPrice(low)!)low=bar.low;
    volume+=BigInt(bar.volume);
  }
  return candleValues({open:first.open,high,low,close:bars[bars.length-1].close,volume:String(volume)});
}
