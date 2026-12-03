// Run against either checkout. The desired results are identical for both pins.
const {readFileSync}=require("node:fs");
const {resolve}=require("node:path");
const {execFileSync}=require("node:child_process");
const {PGlite}=require("@electric-sql/pglite");
const root=resolve(process.argv[2]);
const sha=execFileSync("git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
const {readIntraday}=require(root+"/lib/flight-intraday.ts");
const start=1796182200;
const contracts=[
  "UPSTOX:NATURALGAS:1796192200000:MCX_FO|1","UPSTOX:NATURALGAS:1798794000000:MCX_FO|2",
  "UPSTOX:NATGASMINI:1796192200000:MCX_FO|3","UPSTOX:NATGASMINI:1798794000000:MCX_FO|4",
];
const base={start,end:start+360,cutoff:start+360,contracts,mode:"SYNTHETIC"};
const rows=[];
function check(id,expected,actual){
  rows.push({id,expected,actual,status:JSON.stringify(expected)===JSON.stringify(actual)?"PASS":"FAIL"});
}
(async()=>{
  const db=await PGlite.create();
  try{
    await db.exec(readFileSync(root+"/docs/evidence/frr-03/data_engineering_schema.sql","utf8"));
    const query=async(sql,params)=>(await db.query(sql,params)).rows;
    const [key]=contracts;
    await query("INSERT INTO falcon_frr_snapshot VALUES ($1,'legacy',$2,NULL,$3)",
      [key,start+355,JSON.stringify({price:"301.25",exchangeTradeMs:(start+355)*1000})]);
    const read=async changes=>(await readIntraday(query,{...base,...changes}))[0];
    check("DE-INT-001 unproven snapshot in historical mode",null,(await read({mode:"UPSTOX_HISTORICAL"})).price);
    const add=(at,receipt,capture,payload)=>query(
      "INSERT INTO falcon_frr02_minute VALUES ('SYNTHETIC',$1,'2026-12-02',$2,$3,$3,1,$4,$4,$5)",
      [key,at,receipt,capture,payload]);
    await add(start*1000,(start+60)*1000+1,"precise",
      '["300.000000000000000001","301","299","300.000000000000000001",5]');
    const precise=(await read({})).bars1m[0];
    check("DE-INT-002 exact price","300.000000000000000001",precise?.exact?.close??String(precise?.close));
    await add((start+60)*1000,(start+120)*1000,"large",'["300","301","299","300",9007199254740993]');
    const large=(await read({})).bars1m[1];
    check("DE-INT-002 exact volume","9007199254740993",large?.exact?.volume??null);
    async function outcome(config,project){
      try{return project(await read(config));}catch{return "MANIFEST_REJECTED";}
    }
    check("DE-INT-003 minute-aligned start",start+60,
      await outcome({start:start+60},result=>result.bars1m[0]?.start));
    check("DE-INT-003 millisecond cutoff before receipt",0,
      await outcome({cutoff:undefined,cutoffMs:(start+60)*1000},result=>result.bars1m.length));
    check("DE-INT-003 millisecond cutoff at receipt",1,
      await outcome({cutoff:undefined,cutoffMs:(start+60)*1000+1},result=>result.bars1m.length));
  }finally{await db.close();}
  console.log(JSON.stringify({sha,rows},null,2));
})().catch(error=>{console.error(error);process.exitCode=1;});
