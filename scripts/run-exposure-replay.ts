import {readFileSync} from "node:fs";
import {replayExposure, type Contract, type Session} from "../lib/exposure-replay";

const path=process.argv[2];
if(!path) throw Error("Supply a research manifest with sourced contracts, sessions, fills and marks");
const {initialCapitalInr,contracts,sessions}=JSON.parse(readFileSync(path,"utf8")) as {
 initialCapitalInr:number; contracts:Contract[]; sessions:Session[];
};
console.log(JSON.stringify({qualification:"RESEARCH_ONLY",...replayExposure(initialCapitalInr,contracts,sessions)},null,2));
