const test=require("node:test");
const assert=require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {PGlite}=require("@electric-sql/pglite");
const out=process.env.FRR_TEST_LIB;
const {readIntraday}=require(out+"/flight-intraday.js");
const {manualPosition}=require(out+"/manual-position.js");
const {migrateForecastEvidence,recordForecastEvidence}=require(out+"/flight-forecast-evidence.js");
const sample=require("../integrations/upstox/sample-payload.json");

test("Data Engineering snapshot and both products through the staging schema",async ()=>{
  const db=await PGlite.create();
  try{
    await db.exec(readFileSync("docs/evidence/frr-03/data_engineering_schema.sql","utf8"));
    await db.exec(readFileSync("docs/evidence/frr-04/snapshot-proposal-frr04.1.sql","utf8"));
    await db.exec("INSERT INTO public.falcon_frr04_binding VALUES (true,'SYNTHETIC','frr04.1')");
    const keys=["NATURALGAS","NATGASMINI"].flatMap((p,i)=>[0,1].map((slot)=>
      `UPSTOX:${p}:179${slot?"8794000000":"6192200000"}:MCX_FO|${i*2+slot+1}`));
    for(const key of keys){
      for(const [event,open,high,low,close,volume,receipt] of sample.bars1m){
        const capture=String(event);
        await db.query("INSERT INTO falcon_frr02_minute VALUES ('SYNTHETIC',$1,'2026-12-02',$2,$3,$3,1,$4,$4,$5)",
          [key,event*1000,receipt*1000,capture,JSON.stringify([open,high,low,close,volume])]);
      }
      const receipt=sample.snapshot.receiptUtc*1000;
      const {providerSnapshotMs,exchangeTradeMs,price}=sample.snapshot.observation;
      await db.query("INSERT INTO public.falcon_frr04_snapshot VALUES ('SYNTHETIC',$1,'fixture',$2,$2,$3,$4,$5)",
        [key,receipt,exchangeTradeMs,providerSnapshotMs,price]);
    }
    const query=async (sql,params)=>(await db.query(sql,params)).rows;
    const start=sample.bars1m[0][0];
    const config={mode:"SYNTHETIC",contracts:keys,start,end:start+300};
    const before=await readIntraday(query,{...config,cutoff:sample.snapshot.cutoffUtc});
    assert.ok(before.every(row=>row.priceState==="OBSERVED"&&row.bars5m.length===0&&row.gaps.length===1));
    const later=await readIntraday(query,{...config,cutoff:start+300});
    assert.ok(later.every(row=>row.bars1m.length===5&&row.bars5m[0].volume===25&&row.price===null&&row.state==="STALE"));
  }finally{await db.close();}
});

test("direction-aware position vectors and missing mark",()=>{
  for(const product of ["STANDARD","MINI"])for(const side of ["LONG","SHORT"]){
    const mark=side==="LONG"?280:320;
    const input={side,product,lots:1,entry:300,mark,stressMark:mark,slippage:.4,fees:100};
    const result=manualPosition(input);
    assert.equal(result.entryNotional,product==="STANDARD"?375000:75000);
    assert.equal(result.grossMarkPnl,product==="STANDARD"?-25000:-5000);
    assert.equal(result.stressLoss,product==="STANDARD"?25600:5200);
    assert.equal(manualPosition({...input,mark:NaN,fees:NaN}).grossMarkPnl,null);
    assert.equal(manualPosition({...input,fees:NaN}).stressLoss,null);
  }
});

test("synthetic forecast vintage and exact target are immutable",async ()=>{
  const db=await PGlite.create();
  try{
    const query=async(sql,params)=>(await db.query(sql,params)).rows;
    await migrateForecastEvidence(query);
    const openAt=Date.parse("2026-12-02T09:00:00+05:30");
    const forecast={id:"a".repeat(64),product:"NATGASMINI",contract:"MCX_FO|3",session:"2026-12-02",
      asOf:openAt-1,openAt,closeAt:openAt+3300000,variance:9.42,inputHash:"b".repeat(64),model:"EWMA_094"};
    const outcome={id:forecast.id,product:forecast.product,contract:forecast.contract,session:forecast.session,
      availableAt:forecast.closeAt,open:100,close:102};
    await assert.rejects(recordForecastEvidence(query,forecast,outcome),/missing/);
    assert.equal((await recordForecastEvidence(query,forecast)).status,"PENDING");
    await assert.rejects(recordForecastEvidence(query,{...forecast,variance:NaN}),/Invalid/);
    await assert.rejects(recordForecastEvidence(query,{...forecast,variance:9}),/immutable/);
    await assert.rejects(recordForecastEvidence(query,forecast,{...outcome,product:"NATURALGAS"}),/identity/);
    assert.equal((await recordForecastEvidence(query,forecast,outcome)).status,"SCORED_SYNTHETIC");
    await assert.rejects(recordForecastEvidence(query,forecast,{...outcome,close:101}),/immutable/);
  }finally{await db.close();}
});

test("journal vintages, exclusions and fail-closed inputs",async ()=>{
  const db=await PGlite.create();
  const query=async(sql,args)=>(await db.query(sql,args)).rows;
  const start=1796182200;
  const config={mode:"SYNTHETIC",start,end:start+300,cutoff:start+300,contracts:[
    "UPSTOX:NATURALGAS:1796192200000:MCX_FO|1","UPSTOX:NATURALGAS:1798794000000:MCX_FO|2",
    "UPSTOX:NATGASMINI:1796192200000:MCX_FO|3","UPSTOX:NATGASMINI:1798794000000:MCX_FO|4",
  ]};
  const [key]=config.contracts;
  const insert=(event,available,receipt,order,capture,close,overrides={})=>query(
    "INSERT INTO falcon_frr02_minute VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    [overrides.source??"SYNTHETIC",overrides.key??key,overrides.session??"2026-12-02",
      event*1000,available*1000,receipt*1000,order,capture,String(close),
      overrides.payload??JSON.stringify(["300","310","290",String(close),5])]);
  const read=async(cutoff=config.cutoff)=>(await readIntraday(query,{...config,cutoff}))[0];
  try{
    await assert.rejects(read(),/does not exist/);
    await assert.rejects(readIntraday(async()=>{throw Error("DB unavailable");},config),/DB unavailable/);
    await db.exec(readFileSync("docs/evidence/frr-03/data_engineering_schema.sql","utf8"));
    for(let i=0;i<5;i++){
      const event=start+i*60;
      await insert(event,event+60,event+60,1,"seed-"+i,301);
    }
    await insert(start,start+61,start+130,2,"b",304);
    await insert(start,start+161,start+161,3,"reversion",301);
    await insert(start,start+164,start+164,99,"wrong-source",305,{source:"UPSTOX_STAGING"});
    await insert(start,start+164,start+164,99,"wrong-expiry",305,
      {key:key.replace("1796192200000","1798794000000")});
    assert.equal((await read(start+59)).bars1m.length,0);
    const earlier=await read(start+129);
    assert.equal(earlier.bars1m[0].close,301);
    assert.equal(earlier.bars5m.length,0);
    const middle=(await read(start+130)).bars1m[0];
    assert.deepEqual([middle.close,middle.eventMs,middle.availabilityMs,middle.receiptMs,
      middle.firstAvailabilityMs,middle.firstReceiptMs,middle.revisionOrder,middle.capture],
      [304,start*1000,(start+61)*1000,(start+130)*1000,(start+60)*1000,(start+60)*1000,"2","b"]);
    assert.equal((await read()).bars1m[0].close,301);
    assert.equal((await read()).bars5m[0].volume,25);
    await insert(start,start+170,start+170,3,"conflict",303);
    await insert(start,start+180,start+180,4,"higher-order",302);
    const conflict=await read();
    assert.equal(conflict.recovery,"ORDER_UNRESOLVED");
    assert.deepEqual(conflict.minuteStates[0],{start,state:"ORDER_UNRESOLVED"});
    assert.deepEqual(conflict.fiveMinuteStates,[{start,state:"ORDER_UNRESOLVED"}]);
    assert.equal(conflict.bars1m.some(bar=>bar.start===start),false);
    assert.equal(conflict.bars5m.length,0);
    assert.equal((await read(start+169)).bars1m[0].close,301);
    await insert(start+60,start+121,start+121,null,"unordered",304);
    assert.equal((await read()).minuteStates[1].state,"ORDER_UNRESOLVED");
    await insert(start+120,start+181,start+181,2,"bad-session",301,{session:"2026-12-01"});
    await insert(start+180,start+241,start+241,2,"bad-payload",301,{payload:"[]"});
    const invalid=await read();
    assert.deepEqual(invalid.minuteStates.map(row=>row.state),
      ["ORDER_UNRESOLVED","ORDER_UNRESOLVED","INVALID","INVALID","OBSERVED"]);
    assert.equal(invalid.recovery,"INVALID");
    assert.equal(invalid.bars1m.length,1);
    assert.equal(invalid.bars5m.length,0);
    await query("DELETE FROM falcon_frr02_minute WHERE event_ms=$1",[(start+240)*1000]);
    const missing=(await readIntraday(query,config))[1];
    assert.equal(missing.recovery,"GAPS_OPEN");
    assert.deepEqual(missing.fiveMinuteStates,[{start,state:"MISSING"}]);
    assert.equal(missing.bars5m.length,0);
  }finally{await db.close();}
});
