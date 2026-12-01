import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {replayStrategyExposure} from "../lib/strategy-exposure";
import {validateForward} from "../lib/forward-validation";

const path=process.argv[2];
if(!path)throw Error("Supply a paper execution manifest");
const raw=readFileSync(path);
const m=JSON.parse(raw.toString("utf8")) as {
 evidence:Omit<Parameters<typeof validateForward>[2],"manifestSha256"|"initialCapitalInr">;
 candidate:Parameters<typeof replayStrategyExposure>;
 benchmark:Parameters<typeof replayStrategyExposure>;
};
if(m.candidate[2]!==m.benchmark[2])throw Error("Starting capital must match");
function run(args:Parameters<typeof replayStrategyExposure>){
 const [strategy,rows,capital,contracts,sessions]=args;
 const stressed=sessions.map(session=>({...session,actions:session.actions.map(action=>{
  if(action.kind==="OPEN")return {...action,position:{...action.position,fill:{...action.position.fill,costInr:2*action.position.fill.costInr}}};
  if(action.kind==="CLOSE")return {...action,fill:{...action.fill,costInr:2*action.fill.costInr}};
  return {...action,close:{...action.close,costInr:2*action.close.costInr},open:{...action.open,costInr:2*action.open.costInr}};
 })}));
 return {base:replayStrategyExposure(strategy,rows,capital,contracts,sessions),
  stressed:replayStrategyExposure(strategy,rows,capital,contracts,stressed)};
}
const manifestSha256=createHash("sha256").update(raw).digest("hex");
console.log(JSON.stringify({manifestSha256,...validateForward(run(m.candidate),run(m.benchmark),{
 ...m.evidence,manifestSha256,initialCapitalInr:m.candidate[2],
})},null,2));
