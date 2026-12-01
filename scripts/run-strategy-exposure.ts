import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { replayStrategyExposure } from "../lib/strategy-exposure";

const file=process.argv[2];
if(!file)throw Error("Supply a sourced strategy exposure manifest");
const raw=readFileSync(file);
const m=JSON.parse(raw.toString("utf8")) as {
 args: Parameters<typeof replayStrategyExposure>;
};
console.log(JSON.stringify({manifestSha256:createHash("sha256").update(raw).digest("hex"),
 ...replayStrategyExposure(...m.args)},null,2));
