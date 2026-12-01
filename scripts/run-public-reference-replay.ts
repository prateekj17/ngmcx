import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { runG02, type DailyReference, type ResearchBar } from "../lib/g02-research";

const [mcxPath, eiaPath, fxPath] = process.argv.slice(2);
if (!mcxPath || !eiaPath || !fxPath) throw Error("Supply audited MCX JSON, EIA price history JSON, and FRED DEXINUS CSV");
const load = (path:string)=>readFileSync(path,"utf8");
const mcx=JSON.parse(load(mcxPath)) as {rows:ResearchBar[];sha256:string};
const eiaText=load(eiaPath), fxText=load(fxPath);
const eia=JSON.parse(eiaText) as {rows:{series:string;day:string;price:number}[]};
const us=eia.rows.filter(row=>row.series==="RNGC1").map(row=>({day:row.day,value:row.price}));
const [header,...lines]=fxText.trim().split(/\r?\n/);
if(header!=="observation_date,DEXINUS"&&header!=="DATE,DEXINUS") throw Error("Unexpected FRED header");
const fx=lines.flatMap(line=>{
 const [day,value]=line.split(",");
 return value==="."||value===""?[]:[{day,value:Number(value)}];
});
function prepare(references:DailyReference[]){
 if(!references.length||new Set(references.map(row=>row.day)).size!==references.length||
  references.some(row=>!/^\d{4}-\d{2}-\d{2}$/.test(row.day)||!Number.isFinite(row.value)||row.value<=0))
   throw Error("Invalid reference input");
 return references.sort((a,b)=>a.day.localeCompare(b.day));
}
prepare(us);prepare(fx);
const through=[us.at(-1)!.day,fx.at(-1)!.day].sort()[0];
const rows=mcx.rows.filter(row=>row.day<=through);
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const replay=runG02(rows,us,fx);
console.log(JSON.stringify({qualification:"EXPLORATORY_ONLY",through,mcxSha256:mcx.sha256,
 eiaSha256:hash(eiaText),fxSha256:hash(fxText),replay},null,2));
