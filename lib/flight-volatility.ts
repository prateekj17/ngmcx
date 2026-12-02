// Phase 4 EWMA reference. Units are squared percent log returns.
export function ewmaVariance(realized:number,prior:number) {
  if (!Number.isFinite(realized) || !Number.isFinite(prior) || prior<=0) return null;
  const variance=0.94*prior+(1-0.94)*realized**2;
  return Number.isFinite(variance) && variance>0 ? variance : null;
}

export function gaussianBand95(variance:number) {
  return 1.959963984540054*Math.sqrt(variance);
}

export function flightVolatility(bars:ReadonlyArray<{open:number;close:number;volume:number}>) {
  if (bars.length<20 || bars.some(bar=>!Number.isSafeInteger(bar.volume)||bar.volume<=0||
    ![bar.open,bar.close].every(price=>Number.isFinite(price)&&price>0))) return null;
  const returns=bars.map(bar=>100*(Math.log(bar.close)-Math.log(bar.open)));
  let variance:number|null=returns[0]**2;
  for (const result of returns.slice(1)) {
    variance=variance===0 ? (1-0.94)*result**2 : variance===null ? null : ewmaVariance(result,variance);
  }
  if (!variance || !Number.isFinite(variance)) return null;
  return {sigma:Math.sqrt(variance),band95:gaussianBand95(variance),count:bars.length};
}
