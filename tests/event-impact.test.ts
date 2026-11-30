import assert from "node:assert/strict";
import { type MarketEvent, type MarketMark, measureEventImpact } from "../lib/event-impact";
import { NO_TRADE, researchDecision } from "../lib/research-decision";

const event: MarketEvent = {id:"sample", kind:"storage", source:"test", contract:"standard-Jan",
  availableAt:"2026-11-25T17:00:00Z"};
const cutoff = "2026-11-25T17:30:00Z";
const marks: MarketMark[] = [
  {contract:event.contract, at:"2026-11-25T16:55:00Z",availableAt:"2026-11-25T16:55:01Z",price:300},
  {contract:event.contract, at:"2026-11-25T17:05:00Z",availableAt:"2026-11-25T17:05:01Z",price:306},
];
assert.equal(measureEventImpact(event,marks,cutoff,10).status,"OBSERVED_ASSOCIATION");
assert.equal(measureEventImpact({...event,availableAt:null},marks,cutoff,10).status,"UNVERIFIED_INPUT");
assert.equal(measureEventImpact(event,[{...marks[0],availableAt:cutoff},marks[1]],cutoff,10).status,"MISSING_WINDOW_MARK");
assert.equal(measureEventImpact(event,[marks[0],{...marks[1],contract:"mini-Jan"}],cutoff,10).status,"MISSING_WINDOW_MARK");
assert.equal(measureEventImpact(event,[...marks,{...marks[0],price:302}],cutoff,10).status,"CONFLICTING_MARKS");
assert.equal(measureEventImpact(event,marks,"2026-11-25T17:09:59Z",10).status,"WINDOW_INCOMPLETE");
assert.equal(researchDecision([]).decision,NO_TRADE);
