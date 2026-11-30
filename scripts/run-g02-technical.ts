import { readFileSync } from "node:fs";
import { runG02, type ResearchBar } from "../lib/g02-research";

const path = process.argv[2];
if (!path) throw new Error("Supply the JSON output from scripts/audit-g02-input.py");
const {rows, ...input} = JSON.parse(readFileSync(path, "utf8")) as {rows:ResearchBar[]};
const results = runG02(rows, [], [], "TECHNICAL_ONLY");
const annual = runG02(rows, [], [], "TECHNICAL_ONLY", "CALENDAR_YEAR");
console.log(JSON.stringify({...results, annual, input, benchmark:{name:"cash / no trade", net:0},
  qualification:"EXPLORATORY_ONLY"}, null, 2));
