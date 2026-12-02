// Run with compiled lib modules and a test-only PGlite installation.
const assert = require("node:assert/strict");
const test = require("node:test");
const {PGlite}=require("@electric-sql/pglite");
const {collectFlightBatch,verifyContractMap}=require(process.env.FRR_TEST_LIB+"/upstox-flight.js");
const {migrateFlight,persistFlight,readFlight,summarizeFlight}=require(process.env.FRR_TEST_LIB+"/flight-ledger.js");

const version="a".repeat(64);
const days=["2026-11-23","2026-11-24","2026-11-25"];
const mapping=[
  {key:"MCX_FO|1",product:"NATURALGAS",expiry:"2026-12-28",slot:"FRONT"},
  {key:"MCX_FO|2",product:"NATURALGAS",expiry:"2027-01-27",slot:"NEXT"},
  {key:"MCX_FO|3",product:"NATGASMINI",expiry:"2026-12-28",slot:"FRONT"},
  {key:"MCX_FO|4",product:"NATGASMINI",expiry:"2027-01-27",slot:"NEXT"},
];
const candles=days.map((day,index)=>[day+"T00:00:00+05:30",300,310,295,302+index,100,null]).reverse();
const fake=(bars,status=200)=>async (url,options)=>{
  assert.match(url,/^https:\/\/api\.upstox\.com\/v3\/historical-candle\/MCX_FO%7C[1-4]\/days\/1\/2026-11-25\/2026-11-23$/);
  assert.equal(options.method,"GET");
  assert.equal(options.redirect,"error");
  assert.equal(options.headers.Authorization,undefined);
  return Response.json({status:"success",data:{candles:bars}},{status});
};
const collect=(get)=>collectFlightBatch({
  mapping,mappingVersion:version,expectedSessions:days,from:days[0],through:days[2],
  todayIst:"2026-12-02",mode:"SYNTHETIC",get,
});

test("synthetic transport, migration, independent series, retry and revision",async ()=>{
  const db=await PGlite.create(process.env.FRR_FIXTURE_DATABASE||undefined);
  try {
    const query=async (sql,params)=>(await db.query(sql,params)).rows;
    await migrateFlight(query);
    await migrateFlight(query);
    const batch=await collect(fake(candles));
    assert.equal(batch.length,12);
    assert.equal((await persistFlight(query,batch)).length,12);
    assert.equal((await persistFlight(query,batch)).length,0);
    assert.equal((await readFlight(query,"UPSTOX_HISTORICAL",version)).length,0);
    const amended=await collect(fake([[...candles[0].slice(0,4),305,101,1000],...candles.slice(1)]));
    assert.equal((await persistFlight(query,amended)).length,4);
    const summary=summarizeFlight(await readFlight(query,"SYNTHETIC",version));
    assert.equal(summary.length,4);
    assert.ok(summary.every(row=>row.close===305 && row.sessionRange===15 && row.sessions===3 &&
      row.oi===1000 && row.sma20===null));
    assert.equal((await query("select count(*)::int AS count from falcon_flight_daily"))[0].count,16);
  } finally {await db.close();}
});

test("identities, missing sessions, duplicate candles and rate limiting fail closed",async ()=>{
  assert.throws(()=>verifyContractMap([...mapping.slice(0,3),mapping[0]]),/Invalid/);
  await assert.rejects(collect(fake(candles.slice(1))),/coverage/);
  await assert.rejects(collect(fake([...candles,candles[0]])),/observation/);
  await assert.rejects(collect(fake(candles,429)),/429/);
  await assert.rejects(collect(undefined),/Synthetic transport/);
});

test("Phase 4 EWMA golden case and archive warmup",()=>{
  const {ewmaVariance,gaussianBand95,flightVolatility}=require(process.env.FRR_TEST_LIB+"/flight-volatility.js");
  const fixture=require("../integrations/quant-reference/golden.json").forecast_cases[0];
  const variance=ewmaVariance(fixture.realized,fixture.previous);
  assert.ok(Math.abs(variance-fixture.variance_pct2)<1e-12);
  assert.ok(Math.abs(gaussianBand95(variance)-fixture.band95_upper_pct)<1e-9);
  const rows=Array.from({length:20},()=>({open:100,close:101,volume:1}));
  assert.equal(flightVolatility(rows.slice(1)),null);
  assert.ok(Math.abs(flightVolatility(rows).sigma-100*Math.log(1.01))<1e-12);
  rows[0].volume=0;
  assert.equal(flightVolatility(rows),null);
});
