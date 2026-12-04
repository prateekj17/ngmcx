const assert=require("node:assert/strict");
const {spawn}=require("node:child_process");
const {randomBytes}=require("node:crypto");
const password=randomBytes(24).toString("hex");
const authorization="Basic "+Buffer.from("owner:"+password).toString("base64");
const api="/api/research/synthetic-adapter";

async function main(){
  const servers=[49364,49365].map((port,index)=>spawn(process.execPath,
    [require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p",String(port)],
    {env:{PATH:process.env.PATH,FALCON_OWNER_PASSWORD:password,FALCON_SYNTHETIC_PREVIEW:"1",
      FALCON_DE_ADAPTER_RUNTIME:index?"python":"replay"},stdio:"inherit"}));
  async function read(port,query=""){
    const response=await fetch("http://127.0.0.1:"+port+api+query,{headers:{authorization}});
    assert.equal(response.status,200);
    return response.json();
  }
  try{
    for(const port of [49364,49365]){
      for(let tries=0;;tries++){
        try{await read(port);break;}
        catch(error){if(tries===40)throw error;await new Promise(resolve=>setTimeout(resolve,150));}
      }
    }
    const [left,right]=await Promise.all([read(49364),read(49365)]);
    assert.equal(left.transport,"REPLAY");
    assert.equal(right.transport,"PYTHON");
    assert.deepEqual({...left,transport:null},{...right,transport:null});
    let count=0;
    for(const {id} of left.contracts){
      let cursor=null;
      for(const [stage] of left.cutoffs.entries()){
        let more=true;
        while(more){
          const query=new URLSearchParams({contract:id,stage:String(stage)});
          if(cursor)query.set("cursor",JSON.stringify(cursor));
          const [recorded,native]=await Promise.all([read(49364,"?"+query),read(49365,"?"+query)]);
          assert.deepEqual(recorded,native);
          count++;
          more=recorded.has_more;
          cursor=recorded.cursor;
        }
      }
    }
    console.log(count+" replay pages exactly matched native DE v0.1.0 responses through the owner API");
  }finally{servers.forEach(server=>server.kill());}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
