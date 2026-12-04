import assert from "node:assert/strict";
import test from "node:test";
import {candleHistory,validatePage} from "../lib/de-synthetic-consumer";
import type {DeEvent,DeField,DePage} from "../lib/de-synthetic-contract";

const field=(value:string):DeField=>({state:"AVAILABLE",value,source_ms:1000});
const row:DeEvent={kind:"CANDLE_1M",contract:"SYNTH:EXACT",batch:1,store_epoch:"epoch",source:"SYNTH_FIXTURE",
  capture_id:"test",raw_sha256:"a".repeat(64),event_ms:1000,availability_ms:1001,receipt_ms:1002,committed_ms:1003,
  fields:{open:field("300"),high:field("302"),low:field("299"),close:field("301"),volume:field("0")}};
const page:DePage={schema_version:"0.1.0",mode:"SYNTHETIC",contract_id:row.contract,cutoff_ms:1003,action:null,
  watermark:{epoch:"epoch",batch:2},snapshot:{state:"UNAVAILABLE",fields:Object.fromEntries(
    ["price","volume","oi","depth"].map(key=>[key,{state:"UNAVAILABLE",value:null,source_ms:null}]))},
  changes:[row],cursor:{batch:2},has_more:false};

test("point-in-time evidence checks exact scope, commit cutoff and monotonic page progress",()=>{
  assert.equal(validatePage(page,row.contract,1003),1);
  assert.throws(()=>validatePage(page,"other",1003));
  assert.throws(()=>validatePage(page,row.contract,1003,"changed-epoch"));
  assert.throws(()=>validatePage({...page,changes:[{...row,committed_ms:1004}]},row.contract,1003));
  assert.throws(()=>validatePage({...page,changes:[row,row]},row.contract,1003));
  assert.throws(()=>validatePage({...page,changes:[],has_more:true},row.contract,1003));
});

test("zero volume remains observed and competing native values withhold the slot",()=>{
  assert.equal(candleHistory([row,row]).bars[0][5],0);
  const conflict={...row,batch:2,fields:{...row.fields,close:field("300.5")}};
  assert.deepEqual(candleHistory([row,conflict]),{bars:[],invalid:0,unresolved:1});
  assert.deepEqual(candleHistory([{...row,fields:{...row.fields,high:field("298")}}]),{bars:[],invalid:1,unresolved:0});
});
