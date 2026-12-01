import assert from "node:assert/strict";
import {alignContracts,curveOn,validBar,validDate,sourceHash,type MarketContract} from "../lib/terminal-market";

const near:MarketContract={symbol:"NATURALGAS",expiry:"2026-12-28",bars:[
 ["2026-11-26",100,103,98,102,20],["2026-11-27",102,104,100,103,18],
]};
const far:MarketContract={symbol:"NATURALGAS",expiry:"2027-01-25",bars:[
 ["2026-11-27",110,113,109,111,6],["2026-11-30",111,114,110,112,8],
]};
assert.deepEqual(alignContracts(near,far),[{day:"2026-11-27",near:103,far:111,spread:8,nearLots:18,farLots:6}]);
assert.equal(alignContracts(near,{...far,symbol:"NATGASMINI"}).length,0);
assert.equal(alignContracts(far,near).length,0);
assert.equal(curveOn([far,near],"NATURALGAS","2026-11-26").length,1);
assert.deepEqual(curveOn([far,near],"NATURALGAS","2026-11-27").map(p=>p.close),[103,111]);
assert.equal(validDate("2026-02-30"),false);
assert.equal(validBar(["2026-11-27",120,113,109,111,6]),false);
assert.equal(validBar(["2026-11-27",110,113,109,111,0]),false);
assert.equal(sourceHash("bad"),false);
