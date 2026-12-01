import { readFileSync } from "node:fs";
import { eventKinds, measureEventHorizons, measureEventImpact, type MarketEvent, type MarketMark } from "../lib/event-impact";

const path = process.argv[2];
if (!path) throw new Error("Supply a JSON study manifest");
const {events, marks, cutoff, windowMinutes} = JSON.parse(readFileSync(path,"utf8")) as {
  events: MarketEvent[]; marks: MarketMark[]; cutoff: string; windowMinutes: number;
};
if (!Array.isArray(events) || !Array.isArray(marks) || new Set(events.map(event=>event.id)).size!==events.length
  || events.some(event=>!eventKinds.includes(event.kind))) throw new Error("Invalid study observations");
const results = events.map(event=>windowMinutes===undefined ? measureEventHorizons(event,marks,cutoff,events) : measureEventImpact(event,marks,cutoff,windowMinutes));
console.log(JSON.stringify({cutoff,windowMinutes,results,interpretation:"Descriptive associations with listed exclusions"},null,2));
