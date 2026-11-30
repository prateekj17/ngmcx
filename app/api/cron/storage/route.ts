import { NextResponse } from "next/server";
import { POST as captureStorage } from "@/app/api/vault/storage/route";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({status: "UNAUTHORIZED"}, {status: 401});
  }
  const refreshSecret = process.env.REFRESH_SECRET;
  if (!refreshSecret) {
    return NextResponse.json({status: "NOT_CONFIGURED"}, {status: 503});
  }
  const result = await captureStorage(new Request(req.url, {
    method: "POST", headers: {authorization: `Bearer ${refreshSecret}`},
  }));
  const body = await result.json();
  if (result.ok && body.officialReport !== "CAPTURED") {
    return NextResponse.json({...body, status: "PARTIAL"}, {status: 502});
  }
  return NextResponse.json(body, {status: result.status});
}
