import {execFile} from "node:child_process";
import {gunzipSync} from "node:zlib";
import {join} from "node:path";
import recording from "../integrations/de-local-0.1.0/preview-recording.json";
import {pageLimit,type DeCatalog,type DeCursor,type DePage} from "./de-synthetic-contract";

type Recorded=Omit<DeCatalog,"transport">&{pages:Record<string,{input:DeCursor;result:DePage}[][]>};
const data=JSON.parse(gunzipSync(Buffer.from(recording.gzipBase64,"base64")).toString()) as Recorded;
const native=()=>process.env.FALCON_DE_ADAPTER_RUNTIME==="python"&&process.env.VERCEL!=="1";

function bridge(request:object):Promise<unknown>{
  return new Promise((resolve,reject)=>{
    const child=execFile("python3",[join(process.cwd(),"integrations/de-local-0.1.0/read_fixture.py")],
      {timeout:5000,maxBuffer:512*1024},(error,stdout)=>{
        if(error){reject(Error("DE_BRIDGE_UNAVAILABLE"));return;}
        try{resolve(JSON.parse(stdout));}catch{reject(Error("DE_BRIDGE_INVALID_RESPONSE"));}
      });
    child.stdin?.on("error",()=>reject(Error("DE_BRIDGE_UNAVAILABLE")));
    child.stdin?.end(JSON.stringify(request));
  });
}

export async function catalog():Promise<DeCatalog>{
  const contracts=data.contracts;
  if(native()){
    const result=await bridge({operation:"contracts"}) as {mode:string;contracts:unknown};
    if(result.mode!=="SYNTHETIC"||JSON.stringify(result.contracts)!==JSON.stringify(contracts))throw Error("DE_CATALOG_MISMATCH");
  }
  return {mode:data.mode,schema_version:data.schema_version,digest:data.digest,contracts,cutoffs:data.cutoffs,
    transport:native()?"PYTHON":"REPLAY"};
}

export async function read(contract:string,stage:number,cursor:DeCursor):Promise<DePage|null>{
  if(!data.contracts.some(item=>item.id===contract)||!Number.isInteger(stage)||stage<0||stage>=data.cutoffs.length)return null;
  const page=data.pages[contract][stage].find(row=>JSON.stringify(row.input)===JSON.stringify(cursor));
  if(!page)return null;
  if(!native())return page.result;
  return await bridge({operation:"read",contract,cursor,cutoff_ms:data.cutoffs[stage],limit:pageLimit,
    stale_after_ms:60000,start_ms:1796364000000,end_ms:1796382000000}) as DePage;
}
