// Run from the repository root after npm run build. All traffic stays on loopback.
const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {readFileSync,writeFileSync,mkdtempSync,rmSync}=require("node:fs");
const {createServer}=require("node:http");
const {tmpdir}=require("node:os");
const {join}=require("node:path");
const {PGlite}=require("@electric-sql/pglite");
const {chromium}=require("playwright");
const chromiumBundle=require("@sparticuz/chromium").default;
const PASSWORD="local-synthetic-fixture-only";
const authorization="Basic "+Buffer.from("owner:"+PASSWORD).toString("base64");
const start=1796182200;
const contracts=[
  "UPSTOX:NATURALGAS:1796192200000:MCX_FO|1","UPSTOX:NATURALGAS:1798794000000:MCX_FO|2",
  "UPSTOX:NATGASMINI:1796192200000:MCX_FO|3","UPSTOX:NATGASMINI:1798794000000:MCX_FO|4",
];
const checks=[];
function check(id,expected,actual){
  checks.push({id,expected,actual});
  assert.deepEqual(actual,expected,id);
}
const listen=server=>new Promise(resolve=>server.listen(0,"127.0.0.1",()=>resolve(server.address().port)));

(async()=>{
  const db=await PGlite.create();
  const dir=mkdtempSync(join(tmpdir(),"frr04-browser-"));
  const appPort=Number(process.env.FRR_BROWSER_PORT??49354);
  const appUrl="http://127.0.0.1:"+appPort;
  let child,browser,transport;
  let unavailable=false,queries=0;
  try{
    await db.exec(readFileSync("docs/evidence/frr-03/data_engineering_schema.sql","utf8"));
    await db.exec(readFileSync("docs/evidence/frr-04/snapshot-proposal-frr04.1.sql","utf8"));
    await db.exec("INSERT INTO public.falcon_frr04_binding VALUES (true,'SYNTHETIC','frr04.1')");
    const add=(key,i,rev,id,payload)=>db.query(
      "INSERT INTO falcon_frr02_minute VALUES ('SYNTHETIC',$1,'2026-12-02',$2,$3,$3,$4,$5,$5,$6)",
      [key,(start+i*60)*1000,(start+(i+1)*60)*1000,rev,id,payload]);
    for(const key of contracts)for(let i=0;i<5;i++)await add(key,i,1,"minute-"+i,'["300","310","290","301",5]');
    await add(contracts[0],0,1,"conflict",'["300","310","290","304",5]');
    transport=createServer(async(req,res)=>{
      queries++;
      try{
        if(unavailable)throw Error("Synthetic transport offline");
        const chunks=[];
        for await(const chunk of req)chunks.push(chunk);
        const {query,params}=JSON.parse(Buffer.concat(chunks));
        assert.match(query,/^SELECT/);
        const result=await db.query(query,params,{rowMode:"array"});
        res.writeHead(200,{"Content-Type":"application/json"});
        res.end(JSON.stringify(result));
      }catch(error){
        res.writeHead(503,{"Content-Type":"application/json"});
        res.end(JSON.stringify({message:error.message}));
      }
    });
    const transportPort=await listen(transport);
    const preload=join(dir,"neon-loopback.cjs");
    writeFileSync(preload,`const fetchOriginal=globalThis.fetch;
globalThis.fetch=(url,options)=>{
  const target=String(url?.url??url);
  if(target==="https://api.invalid/sql")return fetchOriginal("http://127.0.0.1:${transportPort}",options);
  if(!/^https?:\\/\\/(127\\.0\\.0\\.1|localhost)(:|\\/)/.test(target))throw Error("External traffic disabled in fixture");
  return fetchOriginal(url,options);
};`);
    child=spawn(process.execPath,["--require",preload,require.resolve("next/dist/bin/next"),"start",
      "--hostname","127.0.0.1","--port",String(appPort)],{
      env:{PATH:process.env.PATH,NEXT_TELEMETRY_DISABLED:"1",FALCON_OWNER_PASSWORD:PASSWORD,
        FALCON_INTRADAY_DATABASE_URL:"postgres://fixture:fixture@ep-frr04-fixture.invalid/synthetic",
        FALCON_INTRADAY_MODE:"SYNTHETIC",
        FALCON_INTRADAY_SESSION:JSON.stringify({start,end:start+300,cutoffMs:(start+300)*1000+1,contracts})},
      stdio:["ignore","inherit","inherit"],
    });
    for(let attempt=0;attempt<40;attempt++){
      if(child.exitCode!==null)throw Error("Next exited before ready");
      try{await fetch(appUrl);break;}catch{await new Promise(resolve=>setTimeout(resolve,250));}
    }
    const api=appUrl+"/api/flight/intraday";
    const authenticated=()=>fetch(api,{headers:{authorization}});
    check("Anonymous route denied",401,(await fetch(api)).status);
    check("Unauthorized request made no database call",0,queries);
    const response=await authenticated();
    check("Authorized route status",200,response.status);
    check("Private no-store","private, no-store",response.headers.get("cache-control"));
    const sample=await response.json();
    check("Synthetic mode","SYNTHETIC",sample.mode);
    check("Four exact contracts",contracts,sample.contracts.map(row=>row.contract));
    check("Ambiguity masks only dependent five-minute rollup",[0,1,1,1],sample.contracts.map(row=>row.bars5m.length));
    check("No exchange-qualified OI or depth",true,sample.contracts.every(row=>
      row.oi==="UNAVAILABLE_SOURCE_CLOCK"&&row.depth==="UNAVAILABLE_SOURCE_CLOCK"));

    browser=await chromium.launch({executablePath:await chromiumBundle.executablePath(),args:chromiumBundle.args});
    for(const width of [1440,375]){
      const context=await browser.newContext({viewport:{width,height:900},extraHTTPHeaders:{authorization}});
      await context.route("**/*",route=>route.request().url().startsWith(appUrl+"/")?route.continue():route.abort());
      const page=await context.newPage();
      for(const path of ["/flight","/opportunity-scanner","/manual-workspace","/risk","/markets","/journal"]){
        check(`Chromium ${width} ${path}`,200,(await page.goto(appUrl+path)).status());
        await page.locator("main").first().waitFor();
        if(path==="/flight"){
          await page.getByText("ORDER_UNRESOLVED",{exact:true}).waitFor();
          check(`Conflict visible at ${width}`,1,await page.getByText("ORDER_UNRESOLVED",{exact:true}).count());
        }
        if(path==="/opportunity-scanner"){
          await page.getByText("NO TRADE — EDGE INSUFFICIENT",{exact:true}).waitFor();
          check(`No-trade visible at ${width}`,1,await page.getByText("NO TRADE — EDGE INSUFFICIENT",{exact:true}).count());
        }
      }
      await context.close();
    }
    await db.exec("UPDATE public.falcon_frr04_binding SET source='UPSTOX_STAGING'");
    const shared=await authenticated();
    check("Mismatched database source fails closed",503,shared.status);
    check("Shared database envelope",{status:"UNAVAILABLE"},await shared.json());
    await db.exec("UPDATE public.falcon_frr04_binding SET source='SYNTHETIC'");
    await db.exec("ALTER TABLE falcon_frr02_minute RENAME TO disabled_journal");
    const missing=await authenticated();
    check("Missing schema status",503,missing.status);
    check("Missing schema envelope",{status:"UNAVAILABLE"},await missing.json());
    unavailable=true;
    const offline=await authenticated();
    check("Unavailable DB status",503,offline.status);
    check("Unavailable DB envelope",{status:"UNAVAILABLE"},await offline.json());
  }finally{
    if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(checks,null,2)+"\n");
    await browser?.close();
    child?.kill();
    transport?.close();
    await db.close();
    rmSync(dir,{recursive:true,force:true});
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
