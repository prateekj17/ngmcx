import {catalog,read} from "@/lib/de-synthetic-server";

const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
  const query=new URL(request.url).searchParams;
  try{
    if(!query.size)return Response.json(await catalog(),{headers});
    const contract=query.get("contract");
    const stage=query.get("stage");
    const cursor=query.get("cursor");
    if(contract&&stage!==null&&/^\d$/.test(stage)&&(!cursor||cursor.length<=1024)){
      let decoded:unknown=null;
      try{decoded=cursor?JSON.parse(cursor):null;}catch{return Response.json({error:"INVALID_CURSOR",action:null},{status:400,headers});}
      const result=await read(contract,Number(stage),decoded);
      if(result)return Response.json(result,{headers});
    }
    return Response.json({error:"INVALID_SCOPE_OR_CURSOR",action:null},{status:400,headers});
  }catch{
    return Response.json({error:"SYNTHETIC_ADAPTER_UNAVAILABLE",action:null},{status:503,headers});
  }
}
