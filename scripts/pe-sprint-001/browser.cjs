const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium}=require("playwright");
async function launchBrowser(){
  if(process.env.CHROMIUM_PATH)return chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]});
  const bundle=require("@sparticuz/chromium").default;
  return chromium.launch({executablePath:await bundle.executablePath(),args:bundle.args});
}
const password="local-paper-preview-fixture-only";
const authorization="Basic "+Buffer.from("owner:"+password).toString("base64");
const port=49361;
const url="http://127.0.0.1:"+port;
const output=process.argv[2];
const opening=Date.parse("2026-12-03T09:02:00+05:30")/1000;
const expiryEpoch=date=>Date.parse(date+"T23:55:00+05:30");
const contracts=["NATURALGAS","NATGASMINI"].flatMap((product,p)=>
  ["2026-12-28","2027-01-25"].map((expiry,e)=>{
    const index=p*2+e;
    const bars1m=Array.from({length:125},(_,i)=>{
      const close=300+index*50+i/10;
      const start=opening+i*60;
      const volume=i<10?0:10;
      return {start,open:close,high:close+1,low:close-1,close,volume,eventMs:start*1000,
        availabilityMs:(start+60)*1000,receiptMs:(start+60)*1000,exact:{volume:String(volume)}};
    });
    return {contract:`UPSTOX:${product}:${expiryEpoch(expiry)}:MCX_FO|${index+1}`,
      mode:"SYNTHETIC",source:"SYNTHETIC",interfaceVersion:"frr04.1",state:"MISSING",priceState:"MISSING",cutoffMs:(opening+125*60)*1000,
      recovery:"COMPLETE_THROUGH_CUTOFF",minuteStates:bars1m.map(row=>({start:row.start,state:"OBSERVED"})),fiveMinuteStates:[],bars1m,bars5m:[]};
  }));
const checks=[];
function check(id,expected,actual){
  checks.push({id,expected,actual});
  assert.deepEqual(actual,expected,id);
}

(async()=>{
  mkdirSync(output,{recursive:true});
  // The application remains owner-gated. The browser injects an explicitly synthetic reader response.
  const server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p",String(port)],{
    env:{PATH:process.env.PATH,FALCON_OWNER_PASSWORD:password,NEXT_TELEMETRY_DISABLED:"1"},stdio:"inherit",
  });
  let browser;
  try{
    for(let attempt=0;attempt<50;attempt++){
      try{await fetch(url);break;}catch{await new Promise(resolve=>setTimeout(resolve,150));}
    }
    check("anonymous integrated terminal locked",401,(await fetch(url+"/integrated-research/sprint-001")).status);
    check("anonymous scientific readiness locked",401,(await fetch(url+"/scientific-readiness")).status);
    check("anonymous Navigator locked",401,(await fetch(url+"/navigator")).status);
    const owner=await fetch(url+"/navigator",{headers:{authorization}});
    check("owner admitted",200,owner.status);
    check("private no-store","private, no-store",owner.headers.get("cache-control"));
    browser=await launchBrowser();
    for(const width of [1440,375]){
      const context=await browser.newContext({viewport:{width,height:960},extraHTTPHeaders:{authorization}});
      const external=[];
      await context.route("**/*",route=>{
        const target=new URL(route.request().url());
        if(target.origin!==url){external.push(target.origin);return route.abort();}
        if(target.pathname==="/api/flight/intraday")return route.fulfill({json:{
          mode:"SYNTHETIC",contracts,session:{archiveStart:opening,archiveEnd:opening+36000,reviewedOpen:opening},
        }});
        if(target.pathname.startsWith("/api/"))return route.fulfill({status:503,json:{status:"UNAVAILABLE"}});
        return route.continue();
      });
      let page=await context.newPage();
      await page.goto(url);
      await page.getByText(/UPSTOX:NATGASMINI/).first().waitFor();
      check(`four coverage rows ${width}`,4,await page.getByText(/UPSTOX:NATURALGAS|UPSTOX:NATGASMINI/).count());
      check(`no automatic expiry ${width}`,"",await page.getByLabel("Contract expiry").inputValue());
      await page.getByLabel("Product",{exact:true}).selectOption("NATGASMINI");
      await page.getByLabel("Contract expiry").selectOption("2027-01-25");
      await page.getByRole("button",{name:"10m",exact:true}).click();
      await page.locator("canvas").waitFor();
      check(`synthetic chart has movement ${width}`,true,await page.getByText(/Displacement .*Velocity/).isVisible());
      check(`desktop/mobile layout fits ${width}`,true,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.getByText("By timeframe",{exact:true}).first().click();
      check(`reviewed radar window counts ${width}`,true,
        await page.getByText("10m · Complete 12 · Unresolved 0 · Missing 0 · Invalid 0 · Zero volume 1",{exact:true}).first().isVisible());
      check(`unqualified acceleration withheld ${width}`,true,await page.getByText(/Acceleration unavailable/).isVisible());
      await page.screenshot({path:join(output,`vision-${width}.png`),fullPage:true});
      await page.getByRole("main").getByRole("link",{name:"Paper Navigator"}).click();
      await page.getByRole("heading",{name:/Navigator · Manual/}).waitFor();
      check(`shared product ${width}`,"NATGASMINI",await page.getByLabel("Product",{exact:true}).inputValue());
      check(`shared expiry ${width}`,"2027-01-25",await page.getByLabel("Contract expiry").inputValue());
      await page.getByLabel("Lots",{exact:true}).fill("2");
      await page.getByLabel("Simulated fill price").fill("300.01");
      await page.getByLabel(/Costs\/lot/).fill("25");
      await page.getByRole("button",{name:"Record simulation"}).click();
      await page.getByText(/Simulated entry recorded/).waitFor();
      await page.getByRole("button",{name:"EXIT",exact:true}).click();
      await page.getByLabel("Open paper position").selectOption({index:1});
      await page.getByLabel("Lots",{exact:true}).fill("1");
      await page.getByLabel("Simulated fill price").fill("301.01");
      await page.getByLabel(/Costs\/lot/).fill("30");
      await page.getByRole("button",{name:"Record simulation"}).click();
      await page.getByText(/Simulated exit recorded/).waitFor();
      check(`exact net after partial exit ${width}`,1,await page.getByText("195",{exact:true}).count());
      await page.reload();
      await page.getByText("195",{exact:true}).waitFor();
      check(`deterministic reload ${width}`,2,await page.getByText(/Simulated (entry|exit) recorded/).count());
      check(`no trade ${width}`,1,await page.getByText("NO TRADE — EDGE INSUFFICIENT",{exact:true}).count());
      check(`external requests ${width}`,[],external);
      await page.getByRole("button",{name:"CORRECT",exact:true}).click();
      await page.getByLabel("Recorded fill").selectOption({index:2});
      await page.getByLabel("Correction reason").fill("Verified paper transcription");
      await page.getByLabel("Lots",{exact:true}).fill("1");
      await page.getByLabel("Simulated fill price").fill("302.01");
      await page.getByLabel(/Costs\/lot/).fill("30");
      await page.getByRole("button",{name:"Append fill correction"}).click();
      await page.getByText("445",{exact:true}).waitFor();
      check(`corrected gross less costs ${width}`,1,await page.getByText("445",{exact:true}).count());
      check(`original retained with superseded preview ${width}`,1,await page.getByText(/Simulated exit recorded.*SUPERSEDED/).count());
      const downloaded=page.waitForEvent("download");
      await page.getByRole("button",{name:"Export paper journal"}).click();
      const archive=await downloaded;
      const path=join(output,`paper-${width}.json`);
      await archive.saveAs(path);
      await page.close();
      page=await context.newPage();
      await page.goto(url+"/navigator");
      await page.getByText("445",{exact:true}).waitFor();
      check(`retained after closing the tab ${width}`,1,await page.getByText("445",{exact:true}).count());
      await page.getByLabel("Restore paper journal").setInputFiles({name:"corrupt.json",mimeType:"application/json",
        buffer:Buffer.from('{"payload":"tampered","sha256":"bad"}')});
      await page.locator("main").getByRole("alert").waitFor();
      check(`corrupt restore rejected ${width}`,"Paper archive integrity check failed",await page.locator("main").getByRole("alert").innerText());
      await page.getByLabel("Restore paper journal").setInputFiles(path);
      await page.getByText("Journal restored and verified.",{exact:true}).waitFor();
      check(`verified restore preserved totals ${width}`,1,await page.getByText("445",{exact:true}).count());
      await page.screenshot({path:join(output,`navigator-${width}.png`),fullPage:true});
      await page.goto(url+"/scientific-readiness");
      await page.getByRole("heading",{name:"Scientific integration readiness"}).waitFor();
      check(`eight readiness strategies ${width}`,8,await page.locator("main table tbody tr").count());
      check(`synthetic feature badge ${width}`,1,await page.getByText("SYNTHETIC_ONLY · enrollment blocked",{exact:true}).count());
      check(`authorized local status unavailable ${width}`,1,await page.getByText("Authorized local interface unavailable",{exact:true}).count());
      check(`all Navigator actions disabled ${width}`,1,await page.getByText("DISABLED · HOLD, REDUCE, PROTECT and EXIT",{exact:true}).count());
      check(`duplicate evidence quarantined ${width}`,2,await page.getByText(/observation.*DUPLICATE_IDENTITY/).count());
      check(`no dependent feature in quarantine example ${width}`,1,await page.getByText("0 eligible features in the repeated-identity fixture",{exact:true}).count());
      check(`readiness no trade ${width}`,1,await page.getByText("NO TRADE — EDGE INSUFFICIENT",{exact:true}).count());
      check(`readiness layout fits ${width}`,true,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      check(`readiness external requests ${width}`,[],external);
      await page.screenshot({path:join(output,`scientific-readiness-${width}.png`),fullPage:true});
      await page.goto(url+"/integrated-research/sprint-001");
      await page.getByRole("heading",{name:"Integrated Research Terminal"}).waitFor();
      check(`header identifies synthetic UAT ${width}`,1,
        await page.getByText("Synthetic UAT · December 2026 and January 2027 MCX fixtures",{exact:true}).count());
      check(`Lab reflects synthetic corrective acceptance ${width}`,1,
        await page.getByText("QRI-005A v0.1.1-review · PASS for the tested synthetic corrective scope.",{exact:true}).count());
      check(`Lab keeps genuine qualification pending ${width}`,1,
        await page.getByText(/Independent scientific validation, genuine-data enrollment and predictive activation remain pending/).count());
      check(`integrated starts without expiry ${width}`,"",await page.getByLabel("Contract expiry").inputValue());
      await page.getByLabel("Contract expiry").selectOption("2027-01-25");
      const identity=page.getByRole("region",{name:"Exact contract context"});
      check(`standard exact identity ${width}`,true,await identity.getByText(/fixture-MCX-2.*fixture:NATURALGAS:2027-01-25/).isVisible());
      await page.getByRole("button",{name:"Watch fixture-MCX-2"}).click();
      check(`exact watchlist toggle ${width}`,"true",await page.getByRole("button",{name:"Watch fixture-MCX-2"}).getAttribute("aria-pressed"));
      check(`quarantine cannot qualify freshness ${width}`,true,await page.getByText(/Qualified freshness UNAVAILABLE.*Quarantined rows 1/).isVisible());
      check(`five observation frames ${width}`,5,await page.getByRole("group",{name:"Observation timeframe"}).getByRole("button").count());
      check(`standard incomplete frame ${width}`,true,await page.getByText("15m · MISSING",{exact:true}).isVisible());
      await page.getByLabel("Product",{exact:true}).selectOption("NATGASMINI");
      check(`no rollover on product switch ${width}`,"",await page.getByLabel("Contract expiry").inputValue());
      await page.getByLabel("Contract expiry").selectOption("2026-12-28");
      check(`mini exact identity ${width}`,true,await identity.getByText(/fixture-MCX-3.*fixture:NATGASMINI:2026-12-28/).isVisible());
      await page.getByRole("button",{name:"60m",exact:true}).click();
      check(`mini unresolved hour ${width}`,true,await page.getByText("60m · UNRESOLVED",{exact:true}).isVisible());
      for(const scenario of ["WAIT","ENTER LONG","ENTER SHORT","HOLD","BOOK PARTIAL","PROTECT","REDUCE","EXIT FULL","RE-ENTER","NO TRADE"]){
        await page.getByLabel("Synthetic scenario").selectOption(scenario);
        check(`synthetic ${scenario} ${width}`,`Synthetic state preview · ${scenario}`,await page.getByTestId("scenario-preview").innerText());
      }
      check(`Guardian still no trade ${width}`,1,await page.getByText("NO TRADE — EDGE INSUFFICIENT",{exact:true}).count());
      check(`Connect delivery disabled ${width}`,1,await page.getByText("Delivery disabled",{exact:true}).count());
      await page.getByText("Append-only fixture research ledger",{exact:true}).click();
      check(`original and correction retained ${width}`,1,await page.getByText(/Supersedes log-example-execution/).count());
      check(`integrated layout fits ${width}`,true,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await page.screenshot({path:join(output,`integrated-research-${width}.png`),fullPage:true});
      await page.getByRole("main").getByRole("link",{name:"Open manual paper journal"}).click();
      await page.getByRole("heading",{name:/Navigator · Manual/}).waitFor();
      check(`shared selection survives module navigation ${width}`,["NATGASMINI","2026-12-28"],
        [await page.getByLabel("Product",{exact:true}).inputValue(),await page.getByLabel("Contract expiry").inputValue()]);
      check(`manual paper record retained ${width}`,1,await page.getByText("445",{exact:true}).count());
      check(`integrated external requests ${width}`,[],external);
      await context.close();
    }
  }finally{
    writeFileSync(join(output,"browser.json"),JSON.stringify(checks,null,2)+"\n");
    await browser?.close();
    server.kill();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
