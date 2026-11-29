import { NextResponse } from "next/server";
import { applyBrowserCookie, browserIdFromRequest } from "@/server/browser-id";
import { rewardSummary } from "@/server/check-reward";
import { clientIp, rateLimit } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const identity = await browserIdFromRequest(request);
  const limited = rateLimit({ id: identity.id, ip: clientIp(request) });
  if (!limited.ok) return NextResponse.json({ ok: false, message: limited.message }, { status: 429 });
  const summary = await rewardSummary(identity.id);
  const response = NextResponse.json({ ok: true, earned: summary.earned, pending: summary.pending });
  return applyBrowserCookie(response, identity.sealed, request);
}
