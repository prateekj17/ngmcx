const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const {writeFileSync,readFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium}=require("playwright");

const output=process.argv[2];
const alternate=JSON.parse(readFileSync(join(output,"mutation.json"),"utf8"));
const password=randomBytes(24).toString("hex");
const authorization="Basic "+Buffer.from("owner:"+password).toString("base64");
const origin="http://127.0.0.1:49363";
const api="/api/research/synthetic-adapter";
const exact="SYNTH:MCX:NATURALGAS:2026-12";
const checks=[];
function check(name,actual,expected){
  assert.deepEqual(actual,expected,name);
  checks.push(name);
}
async function waitForServer(){
  for(let count=0;count<50;count++){
    try{return await fetch(origin);}catch{await new Promise(resolve=>setTimeout(resolve,150));}
  }
  throw Error("Preview did not start");
}
async function main(){
  const server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p","49363"],{
    env:{PATH:process.env.PATH,FALCON_OWNER_PASSWORD:password,VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"falcon-v2-pe-integrated-002"},
    stdio:"inherit",
  });
  let browser;
  try{
    check("anonymous owner gate",(await waitForServer()).status,401);
    check("anonymous API gate",(await fetch(origin+api)).status,401);
    const owner={headers:{authorization}};
    for(const path of ["/api/flight/intraday","/api/terminal/contracts","/api/cron/storage","/vault"]){
      check("isolated "+path,(await fetch(origin+path,owner)).status,404);
    }
    const query=new URLSearchParams({contract:exact,stage:"1"});
    check("later cutoff cannot bootstrap with foreign cursor",(await fetch(origin+api+"?"+query,owner)).status,400);
    browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
    for(const width of [1440,375]){
      const context=await browser.newContext({viewport:{width,height:900},httpCredentials:{username:"owner",password}});
      const page=await context.newPage();
      await page.goto(origin);
      const selector=page.getByLabel("Exact DE contract");
      await page.getByText("Select an exact contract to start").waitFor();
      check(`four exact contracts ${width}`,await selector.locator("option").count(),5);
      for(const [contract,state] of [
        [exact,"AVAILABLE"],["SYNTH:MCX:NATGASMINI:2026-12","UNAVAILABLE"],
        ["SYNTH:MCX:NATURALGAS:2027-01","INVALID"],["SYNTH:MCX:NATGASMINI:2027-01","UNRESOLVED"],
      ]){
        await selector.selectOption(contract);
        await page.getByText("Synthetic cutoff 1 of 4",{exact:true}).waitFor();
        check(`independent OI ${width} ${contract}`,await page.getByRole("region",{name:"Open interest"}).getByText(state+" · SYNTHETIC",{exact:true}).count(),1);
      }
      await selector.selectOption(exact);
      await page.getByText("Synthetic cutoff 1 of 4",{exact:true}).waitFor();
      check(`zero volume ${width}`,await page.getByRole("region",{name:"Volume",exact:true}).locator("strong").innerText(),"0");
      await page.getByRole("button",{name:"30m",exact:true}).click();
      check(`30m gated ${width}`,await page.getByText(/30m candles gated/).isVisible(),true);
      await page.getByRole("button",{name:"Daily",exact:true}).click();
      check(`daily gated ${width}`,await page.getByText(/Daily candles gated/).isVisible(),true);
      await page.getByRole("button",{name:"1m",exact:true}).click();
      for(let stage=2;stage<=4;stage++){
        await page.getByRole("button",{name:"Advance synthetic cutoff"}).click();
        await page.getByText(`Synthetic cutoff ${stage} of 4`,{exact:true}).waitFor();
      }
      check(`retained native tape ${width}`,await page.getByText(/150 observed candles/).isVisible(),true);
      check(`stale price ${width}`,await page.getByRole("region",{name:"Price",exact:true}).getByText("STALE · SYNTHETIC",{exact:true}).count(),1);
      const active=page.locator(".mi-ohlc time");
      const previous=await active.innerText();
      await page.locator("canvas").press("ArrowLeft");
      check(`sparse candle inspection ${width}`,(await active.innerText())!==previous,true);
      check(`layout fits ${width}`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      await page.getByLabel("Sealed lifecycle case").selectOption("ORB-LONG-TARGET");
      check(`sealed QR outcome ${width}`,await page.getByText("37",{exact:true}).count(),1);
      await page.screenshot({path:join(output,`integrated-${width}.png`),fullPage:true});
      await page.getByRole("navigation",{name:"Research terminal sections"}).getByRole("link",{name:"Navigator"}).click();
      await page.getByRole("heading",{name:/Navigator · Manual/}).waitFor();
      await page.getByLabel("Contract expiry").selectOption("2026-12-28");
      await page.getByLabel("Lots",{exact:true}).fill("2");
      await page.getByLabel("Simulated fill price").fill("300.00");
      await page.getByLabel(/Costs\/lot/).fill("10");
      await page.getByRole("button",{name:"Record simulation"}).click();
      await page.getByRole("button",{name:"Book partial"}).click();
      await page.getByLabel("Lots",{exact:true}).fill("1");
      await page.getByLabel("Simulated fill price").fill("301.00");
      await page.getByRole("button",{name:"Record simulation"}).click();
      await page.getByRole("button",{name:"Record protection note"}).click();
      await page.getByLabel("Reason",{exact:true}).fill("Manual UAT protection note");
      await page.getByRole("button",{name:"Record simulation"}).click();
      await page.getByText(/PROTECT · Manual UAT/).waitFor();
      await page.screenshot({path:join(output,`navigator-${width}.png`),fullPage:true});
      await page.getByRole("button",{name:"Record full exit"}).click();
      check(`full exit uses residual ${width}`,await page.getByText("Full exit size 1 lots").isVisible(),true);
      await page.getByLabel("Simulated fill price").fill("302.00");
      await page.getByRole("button",{name:"Record simulation"}).click();
      await page.getByText("Closed",{exact:true}).waitFor();
      checks.push(`manual exit clears remaining exposure ${width}`);
      await context.close();
    }
    const context=await browser.newContext({httpCredentials:{username:"owner",password}});
    const page=await context.newPage();
    let rejectNext=false;
    await page.route("**"+api+"*",async route=>{
      const query=new URL(route.request().url()).searchParams;
      if(!query.size){
        const {pages,...catalog}=alternate;
        return route.fulfill({json:{...catalog,transport:"REPLAY"}});
      }
      const stage=Number(query.get("stage"));
      if(stage===1&&rejectNext){rejectNext=false;return route.fulfill({status:503,json:{error:"test interruption"}});}
      const cursor=JSON.parse(query.get("cursor")??"null");
      const found=alternate.pages[query.get("contract")][stage].find(v=>JSON.stringify(v.input)===JSON.stringify(cursor));
      return route.fulfill({json:found.result});
    });
    await page.goto(origin);
    await page.getByLabel("Exact DE contract").selectOption(exact);
    await page.getByText("Synthetic cutoff 1 of 4",{exact:true}).waitFor();
    rejectNext=true;
    await page.getByRole("button",{name:"Advance synthetic cutoff"}).click();
    await page.locator("main").getByRole("alert").waitFor();
    check("failed refresh retains prior cutoff price",await page.getByRole("region",{name:"Price",exact:true}).locator("strong").innerText(),"300.1");
    await page.getByRole("button",{name:"Retry synthetic read"}).click();
    await page.getByText("Synthetic cutoff 2 of 4",{exact:true}).waitFor();
    for(const [label,value] of [["Price","322.4"],["Volume","7"],["Market depth","321.9 bid / 322.6 ask"]]){
      check("mutated DE input changes "+label,await page.getByRole("region",{name:label,exact:true}).locator("strong").innerText(),value);
    }
    check("mutated native close reaches chart",await page.locator(".mi-ohlc").getByText("315",{exact:true}).count(),1);
    await page.screenshot({path:join(output,"mutated-adapter-1280.png"),fullPage:true});
    await context.close();
  }finally{
    writeFileSync(join(output,"adapter-browser.json"),JSON.stringify(checks,null,2)+"\n");
    await browser?.close();
    server.kill();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
