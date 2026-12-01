import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {replayDeterministicPaper,type FrozenPaperPolicy,type PublishedCalendar,type PublishedEvidence} from "../lib/deterministic-paper";
import {validateForward} from "../lib/forward-validation";
import {fixedStrategies} from "../lib/strategy-exposure";

const [strategy,policyPath,policySha,calendarPath,calendarSha,marketPath,marketSha]=process.argv.slice(2);
if(process.argv.length!==9||!fixedStrategies.some(name=>name===strategy&&name!=="always_long")){
  throw Error("Supply a candidate strategy and three path/SHA-256 pairs for the frozen policy, exchange calendar and market evidence");
}
function pinned<T>(path:string,expected:string):T{
  const raw=readFileSync(path);
  if(!/^[0-9a-f]{64}$/.test(expected)||createHash("sha256").update(raw).digest("hex")!==expected){
    throw Error("Source fingerprint mismatch");
  }
  return JSON.parse(raw.toString("utf8")) as T;
}

const policy=pinned<FrozenPaperPolicy>(policyPath,policySha);
if(policy.calendarSha256!==calendarSha)throw Error("Calendar differs from the frozen policy fingerprint");
const calendar=pinned<PublishedCalendar>(calendarPath,calendarSha);
const market=pinned<PublishedEvidence>(marketPath,marketSha);
const candidate=replayDeterministicPaper(strategy as typeof fixedStrategies[number],policy,calendar,market);
const benchmark=replayDeterministicPaper("always_long",policy,calendar,market);
const manifestSha256=createHash("sha256").update([strategy,policySha,calendarSha,marketSha].join("\n")).digest("hex");
console.log(JSON.stringify({manifestSha256,policySha,calendarSha,marketSha,
  ...validateForward(candidate,benchmark,{...policy,manifestSha256}),
  priceModel:candidate.priceModel,candidate,benchmark,
},null,2));
