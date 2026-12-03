const {readFileSync}=require("node:fs");
const {resolve}=require("node:path");
const {execFileSync}=require("node:child_process");
const {PGlite}=require("@electric-sql/pglite");
const root=resolve(process.argv[2]);
const sha=execFileSync("git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"}).trim();
const {readIntraday}=require(root+"/lib/flight-intraday.ts");
const {decodeOhlcv}=require(root+"/lib/flight-intraday-numeric.ts");

const start=1796182200;
const end=start+600;
const contracts=[
  "UPSTOX:NATURALGAS:1796192200000:MCX_FO|1","UPSTOX:NATURALGAS:1798794000000:MCX_FO|2",
  "UPSTOX:NATGASMINI:1796192200000:MCX_FO|3","UPSTOX:NATGASMINI:1798794000000:MCX_FO|4",
];
const config={start,end,cutoffMs:end*1000,contracts,mode:"SYNTHETIC"};
const actualProducer=JSON.parse(readFileSync(process.argv[3],"utf8"));
const [key]=contracts;
const ddl=name=>readFileSync(root+"/docs/evidence/"+name,"utf8");
const rows=[];
function ck(id,expected,actual){
  rows.push({id,expected,actual,status:JSON.stringify(expected)===JSON.stringify(actual)?"PASS":"FAIL"});
}
async function rejected(fn){try{await fn();return false;}catch{return true;}}
(async()=>{
  const db=await PGlite.create();
  try{
    const query=async(sql,params)=>(await db.query(sql,params)).rows;
    const read=async changes=>(await readIntraday(query,{...config,...changes}))[0];
    await db.exec(ddl("frr-03/data_engineering_schema.sql"));
    ck("missing required source binding",true,await rejected(()=>read({requireBinding:true})));
    await query("INSERT INTO falcon_frr_snapshot VALUES ($1,'legacy',$2,NULL,$3)",
      [key,end-1,'{"price":"999","exchangeTradeMs":1796182799000}']);
    ck("legacy historical snapshot withheld",[null,null],await read({mode:"UPSTOX_HISTORICAL"})
      .then(x=>[x.priceExact,x.snapshotSource]));
    ck("legacy synthetic snapshot withheld",[null,null],await read({})
      .then(x=>[x.priceExact,x.snapshotSource]));
    await db.exec(ddl("frr-04/snapshot-proposal-frr04.1.sql"));
    await db.exec("INSERT INTO public.falcon_frr04_binding VALUES (true,'SYNTHETIC','frr04.1')");
    const addSnapshot=(source,contract,capture,available,receipt,event,price)=>query(
      "INSERT INTO public.falcon_frr04_snapshot VALUES ($1,$2,$3,$4,$5,$6,NULL,$7)",
      [source,contract,capture,available,receipt,event,price]);
    const observed=(start+60)*1000;
    await addSnapshot("SYNTHETIC",key,"s",observed+1,observed+2,observed,"301.000000000000000001");
    ck("shared synthetic database rejected for historical route",true,
      await rejected(()=>read({mode:"UPSTOX_HISTORICAL",requireBinding:true})));
    ck("mixed snapshot source rejected by binding FK",true,
      await rejected(()=>addSnapshot("UPSTOX_STAGING",key,"h",observed+3,observed+3,observed,"303")));
    ck("availability observed but receipt still in future","MISSING",
      (await read({cutoffMs:observed+1})).state);
    const snapshot=await read({cutoffMs:observed+2});
    ck("snapshot exact price and separate clocks",["301.000000000000000001",null,observed,observed+1,observed+2],
      [snapshot.priceExact,snapshot.price,snapshot.tradeExchangeMs,snapshot.snapshotAvailabilityMs,snapshot.snapshotReceiptMs]);
    // Simulate an incorrect restore that omitted the source FK. The reader still predicates on source.
    await db.exec("ALTER TABLE public.falcon_frr04_snapshot DROP CONSTRAINT falcon_frr04_snapshot_source_fkey");
    await addSnapshot("UPSTOX_STAGING",key,"h",observed+5,observed+5,observed,"303");
    ck("mixed snapshot rows still filtered to configured source","s",
      (await read({cutoffMs:observed+6})).snapshotCapture);
    await db.exec("UPDATE public.falcon_frr04_binding SET source='UPSTOX_STAGING'");
    await addSnapshot("SYNTHETIC",key,"newer-s",observed+7,observed+7,observed,"305");
    ck("historical source cannot pick newer synthetic observation",["UPSTOX_STAGING","303"],
      await read({mode:"UPSTOX_HISTORICAL",cutoffMs:observed+8}).then(x=>[x.snapshotSource,x.priceExact]));
    ck("shared historical database rejected for synthetic route",true,
      await rejected(()=>read({requireBinding:true})));
    await db.exec("UPDATE public.falcon_frr04_binding SET source='SYNTHETIC'");
    for(const row of actualProducer)await query("INSERT INTO falcon_frr02_minute VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",row);
    const precise=await read({});
    ck("actual producer row preserves price and signed BIGINT volume",
      ["300.000000000000000001","9223372036854775807",null,null],
      [precise.bars1m[0].exact.close,precise.bars1m[0].exact.volume,precise.bars1m[0].close,precise.bars1m[0].volume]);
    ck("actual producer rollup uses exact sum beyond signed BIGINT",
      "46116860184273879035",precise.bars5m[0].exact.volume);
    const make=(price,volume)=>`["${price}","${price}","${price}","${price}",${volume}]`;
    for(const [id,price,volume,expect] of [
      ["minimum positive quantum","1E-18","0",true],
      ["maximum supported decimal","99999999999999999999.999999999999999999","9223372036854775807",true],
      ["integer overflow price","100000000000000000000","1",false],
      ["precision underflow price","1E-19","1",false],
      ["nonfinite price","Infinity","1",false],
      ["negative price","-1","1",false],
      ["unsafe decimal volume token","300","5.000000000000000001",false],
      ["noninteger exponent volume token","300","5e0",false],
      ["text volume token","300",'"5"',false],
      ["signed BIGINT overflow volume","300","9223372036854775808",false],
    ])ck(id,expect,Boolean(decodeOhlcv(make(price,volume))));
    ck("exact OHLC bounds reject values which round to the same double",null,
      decodeOhlcv('["300.000000000000000001","300","299","300",1]'));
    const minute=(start+60)*1000;
    await query("INSERT INTO falcon_frr02_minute VALUES ('SYNTHETIC',$1,'2026-12-02',$2,$3,$4,2,'late','late',$5)",
      [key,minute,minute+60001,minute+60002,make("305","1")]);
    const revised=async cutoffMs=>(await read({cutoffMs})).bars1m[1]?.exact.close??null;
    ck("before minute completion by 1ms",null,await revised(minute+59999));
    ck("new revision unavailable at earlier millisecond","300.000000000000000001",await revised(minute+60001));
    ck("new revision included at exact receipt millisecond","305",await revised(minute+60002));
    for(let i=5;i<10;i++){
      const event=(start+i*60)*1000;
      await query("INSERT INTO falcon_frr02_minute VALUES ('SYNTHETIC',$1,'2026-12-02',$2,$3,$3,1,$4,$4,$5)",
        [key,event,event+60000,"grid-"+i,make("300","1")]);
    }
    ck("leading and trailing partial wall-clock buckets excluded",[],
      (await read({start:start+60,cutoffMs:end*1000-1})).bars5m.map(x=>x.start));
    ck("wall-clock five-minute bucket becomes complete", [start+300],
      (await read({start:start+60})).bars5m.map(x=>x.start));

    await db.exec(`CREATE ROLE frr04_reader;
      GRANT SELECT ON public.falcon_frr04_binding,public.falcon_frr04_snapshot,public.falcon_frr02_minute TO frr04_reader;
      SET ROLE frr04_reader`);
    ck("SELECT-only database role works",10,(await read({requireBinding:true})).bars1m.length);
    ck("SELECT-only role cannot modify journal",true,
      await rejected(()=>query("DELETE FROM public.falcon_frr02_minute")));
    ck("SELECT-only role cannot mutate snapshot binding",true,
      await rejected(()=>query("UPDATE public.falcon_frr04_binding SET source='UPSTOX_STAGING'")));
    ck("SELECT-only role cannot read legacy snapshots",true,
      await rejected(()=>query("SELECT * FROM public.falcon_frr_snapshot")));
    await db.exec("RESET ROLE");
    await db.exec("ALTER TABLE public.falcon_frr04_snapshot RENAME TO disabled_snapshots");
    ck("partial migration fails closed",true,await rejected(()=>read({requireBinding:true})));
  }finally{await db.close();}
  console.log(JSON.stringify({sha,rows},null,2));
  if(rows.some(row=>row.status!=="PASS"))process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
