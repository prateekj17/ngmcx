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
  const db=await PGlite.create(process.env.FRR_INTRADAY_FIXTURE_DATABASE||undefined);
  try{
    await db.exec(readFileSync("integrations/upstox/schema.sql","utf8"));
    const keys=["NATURALGAS","NATGASMINI"].flatMap((p,i)=>[0,1].map((slot)=>
      `UPSTOX:${p}:179${slot?"8794000000":"6192200000"}:MCX_FO|${i*2+slot+1}`));
    for(const key of keys){
      for(const row of sample.bars1m)await db.query("INSERT INTO falcon_stage_candle VALUES ($1,$2,1,$7,$3,$4,$5,$6,5)",[key,...row.slice(0,5),row[6]]);
      await db.query("INSERT INTO falcon_frr_snapshot VALUES ($1,'fixture',$2,$3,$4)",
        [key,sample.snapshot.receiptUtc,sample.snapshot.observation.providerSnapshotMs,JSON.stringify(sample.snapshot.observation)]);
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
