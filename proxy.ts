import {createHash,createHmac,timingSafeEqual} from "node:crypto";
import {NextResponse,type NextRequest} from "next/server";

import {isSyntheticPreview,previewApi,previewHome,previewRoutes} from "./lib/research-preview";

const digest=(value:string)=>createHash("sha256").update(value).digest();
export function proxy(request:NextRequest) {
  const password=process.env.FALCON_OWNER_PASSWORD;
  const headers={"Cache-Control":"private, no-store"};
  if (!password || password.length<24) return new NextResponse("Owner access is not configured.",{status:503,headers});
  const expected="Basic "+Buffer.from(`owner:${password}`).toString("base64");
  const authorization=request.headers.get("authorization")??"";
  const sign=(expiry:string)=>createHmac("sha256",password).update(`falcon-owner-session-v1:${expiry}`).digest("hex");
  const now=Math.floor(Date.now()/1000);
  const [expiry="",signature=""]=(request.cookies.get("falcon_owner")?.value??"").split(".");
  const sessionExpiry=Number(expiry);
  const authenticated=timingSafeEqual(digest(expected),digest(authorization));
  const hasSession=/^\d{10}$/.test(expiry) && sessionExpiry>now && sessionExpiry<=now+3600 &&
    timingSafeEqual(digest(sign(expiry)),digest(signature));
  if (!authenticated && !hasSession) {
    return new NextResponse("Owner authentication required.",{status:401,headers:{...headers,"WWW-Authenticate":'Basic realm="FALCON Research Edition", charset="UTF-8"'}});
  }
  const pathname=request.nextUrl.pathname;
  const isolated=isSyntheticPreview();
  const previewRoot=isolated&&pathname==="/";
  if(isolated&&!previewRoot&&!previewRoutes.includes(pathname)&&pathname!==previewApi&&!pathname.startsWith("/_next/static/")&&pathname!=="/favicon.ico"){
    return new NextResponse("Unavailable in synthetic preview.",{status:404,headers});
  }
  const response=previewRoot?NextResponse.redirect(new URL(previewHome,request.url)):NextResponse.next();
  response.headers.set("Cache-Control","private, no-store");
  if (authenticated && !hasSession) response.cookies.set("falcon_owner",`${now+3600}.${sign(String(now+3600))}`,{
    httpOnly:true,secure:request.nextUrl.protocol==="https:",sameSite:"strict",maxAge:3600,path:"/",
  });
  return response;
}
export const config={matcher:["/:path*"]};
