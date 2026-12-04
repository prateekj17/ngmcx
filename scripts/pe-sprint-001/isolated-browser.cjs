const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const {mkdirSync,writeFileSync}=require("node:fs");
const {join}=require("node:path");
const {chromium}=require("playwright");

const output=process.argv[2];
const password=randomBytes(32).toString("hex");
const authorization="Basic "+Buffer.from("owner:"+password).toString("base64");
const origin="http://127.0.0.1:49362";
const checks=[];
function check(name,actual,expected){
  assert.deepEqual(actual,expected,name);
  checks.push(name);
}

async function run(){
  mkdirSync(output,{recursive:true});
  const server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p","49362"],{
    env:{PATH:process.env.PATH,FALCON_OWNER_PASSWORD:password,VERCEL_ENV:"preview",VERCEL_GIT_COMMIT_REF:"falcon-v2-pe-integrated-001",NEXT_TELEMETRY_DISABLED:"1"},
    stdio:"inherit",
  });
  let browser;
  try{
    for(let attempt=0;attempt<50;attempt++){
      try{await fetch(origin);break;}catch{await new Promise(resolve=>setTimeout(resolve,150));}
    }
    check("anonymous denied",(await fetch(origin)).status,401);
    const owner={headers:{authorization}};
    for(const path of ["/api/flight/intraday","/api/cron/storage","/vault","/weather-intelligence"]){
      check("isolated "+path,(await fetch(origin+path,owner)).status,404);
    }
    const launchOptions=process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{};
    browser=await chromium.launch(launchOptions);
    for(const width of [1440,375]){
      const context=await browser.newContext({viewport:{width,height:900},httpCredentials:{username:"owner",password}});
      const external=[];
      await context.route("**/*",route=>{
        const target=new URL(route.request().url());
        if(target.origin===origin)return route.continue();
        external.push(target.origin);
        return route.abort();
      });
      const page=await context.newPage();
      await page.goto(origin+"/integrated-research/sprint-001");
      await page.getByRole("heading",{name:"Integrated Research Terminal"}).waitFor();
      check(`isolated landing ${width}`,new URL(page.url()).pathname,"/integrated-research/sprint-001");
      const product=page.getByLabel("Product",{exact:true});
      const expiry=page.getByLabel("Contract expiry");
      for(const [symbol,date,id] of [
        ["NATURALGAS","2026-12-28",1],["NATURALGAS","2027-01-25",2],
        ["NATGASMINI","2026-12-28",3],["NATGASMINI","2027-01-25",4],
      ]){
        await product.selectOption(symbol);
        await expiry.selectOption(date);
        check(`exact fixture ${id} ${width}`,await page.getByRole("region",{name:"Exact contract context"}).getByText(new RegExp("fixture-MCX-"+id)).count(),1);
        for(const timeframe of ["1m","5m","10m","15m","60m"]){
          await page.getByRole("button",{name:timeframe,exact:true}).click();
          check(`chart ${timeframe} fixture ${id} ${width}`,await page.locator("canvas").isVisible(),true);
        }
      }
      await product.selectOption("NATURALGAS");
      await expiry.selectOption("2027-01-25");
      check(`stale OI ${width}`,await page.getByRole("region",{name:"Open interest"}).getByText("STALE",{exact:true}).count(),1);
      check(`unavailable depth ${width}`,await page.getByRole("region",{name:"Market depth"}).getByText("UNAVAILABLE",{exact:true}).count(),1);
      await page.getByRole("button",{name:"15m",exact:true}).click();
      check(`missing last bar disclosed ${width}`,await page.getByText(/Latest interval missing/).isVisible(),true);
      await expiry.selectOption("2026-12-28");
      const inspected=page.locator(".mi-ohlc time");
      const latestTime=await inspected.innerText();
      await page.locator("canvas").press("ArrowLeft");
      check(`keyboard inspects previous OHLC ${width}`,(await inspected.innerText())!==latestTime,true);
      check(`signals disabled ${width}`,await page.getByText("NO TRADE — EDGE INSUFFICIENT",{exact:true}).isVisible(),true);
      check(`isolated layout fits ${width}`,await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      if(width===375){
        await page.getByRole("button",{name:"Open navigation"}).click();
        check("mobile navigation opens",await page.getByRole("navigation",{name:"Terminal navigation"}).isVisible(),true);
        await page.getByRole("button",{name:"Close navigation"}).click();
      }
      for(const [name,selector] of [["market","#market"],["guardian","#guardian"],["radar","#radar"],["strategy-lab","#lab"]]){
        await page.locator(selector).screenshot({path:join(output,`${name}-${width}.png`)});
      }
      await page.screenshot({path:join(output,`terminal-${width}.png`),fullPage:true});
      await page.getByRole("link",{name:"Open manual paper journal"}).click();
      await page.getByRole("heading",{name:/Navigator · Manual/}).waitFor();
      check(`selector persists ${width}`,[await product.inputValue(),await expiry.inputValue()],["NATURALGAS","2026-12-28"]);
      check(`no external requests ${width}`,external,[]);
      await context.close();
    }
  }finally{
    writeFileSync(join(output,"isolated-browser.json"),JSON.stringify(checks,null,2)+"\n");
    await browser?.close();
    server.kill();
  }
}
run().catch(error=>{console.error(error);process.exitCode=1;});
