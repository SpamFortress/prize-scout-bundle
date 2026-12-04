import { NextResponse } from "next/server";
import { CONFIRM_THANKS, type ConfirmFact } from "@/domain/check-reward";
import { PAIRING_EXPIRED_MESSAGE, addonCorsHeaders, authorizeAddonPost, preparePairing } from "@/server/addon-pairing";
import { authorizeBrowserToken } from "@/server/browser-pairing";
import { submitConfirmedFacts } from "@/server/check-reward";
import { clientIp, rateLimit } from "@/server/rate-limit";
import { browserIdFromRequest } from "@/server/browser-id";

export const dynamic = "force-dynamic";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, { status: 204, headers: addonCorsHeaders(request.headers.get("origin")) });
}

export async function POST(request: Request) {
  const headers = addonCorsHeaders(request.headers.get("origin"));
  await preparePairing();
  const auth = authorizeAddonPost(request);
  const bearer = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const browser = auth.ok || auth.status === 403 ? null : await authorizeBrowserToken(bearer);
  if (browser && !browser.ok && browser.message === PAIRING_EXPIRED_MESSAGE) {
    return NextResponse.json({ ok: false, message: browser.message }, { status: 401, headers });
  }
  const identity = await browserIdFromRequest(request);
  const userId = browser && browser.ok ? browser.userId : identity.id;
  const limited = rateLimit({ id: userId, ip: clientIp(request) });
  if (!limited.ok) return NextResponse.json({ ok: false, message: limited.message }, { status: 429, headers });
  if (!auth.ok && (!browser || !browser.ok)) {
    return NextResponse.json({ ok: false, message: browser && !browser.ok ? browser.message : auth.message }, { status: auth.status, headers });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const record = body && typeof body === "object" ? (body as { url?: unknown; html?: unknown; facts?: unknown }) : {};
  const url = typeof record.url === "string" ? record.url : "";
  if (!url.startsWith("https://")) {
    return NextResponse.json({ ok: true, message: "Open the sponsor's https page, then confirm the facts you can read.", pending: true, credited: false, fields: [] }, { headers });
  }
  const html = typeof record.html === "string" ? record.html : "";
  const facts = record.facts && typeof record.facts === "object" ? (record.facts as Partial<Record<ConfirmFact, string>>) : {};
  const result = await submitConfirmedFacts({ userId, ip: clientIp(request), url, html, facts });
  return NextResponse.json({ ...result, message: result.message || CONFIRM_THANKS }, { headers });
}
