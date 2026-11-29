import { NextResponse } from "next/server";
import { browserIdFromRequest, clearBrowserCookieHeader, requestIsLoopback } from "@/server/browser-id";
import { deleteBrowserData, deletionConfirmOk } from "@/server/delete-user";
import { OWNER_BROWSER_ID } from "@/server/user-scope";
import { clientIp, rateLimit } from "@/server/rate-limit";

/** Deletes the documents for this browser id and clears the ps_id cookie. */
export async function POST(request: Request) {
  const identity = await browserIdFromRequest(request);
  const limited = rateLimit({ id: identity.id, ip: clientIp(request) });
  if (!limited.ok) return NextResponse.json({ ok: false, message: limited.message }, { status: 429 });
  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }
  const confirm = body && typeof body === "object" && "confirm" in body ? (body as { confirm?: unknown }).confirm : undefined;
  if (!deletionConfirmOk(identity.id, confirm)) {
    const owner = identity.id === OWNER_BROWSER_ID;
    const message = owner ? "Type DELETE to remove the owner copy." : "Confirm deletion first.";
    return NextResponse.json({ ok: false, message, owner }, { status: 400 });
  }
  await deleteBrowserData(identity.id);
  const response = NextResponse.json({ ok: true, cleared: true });
  response.headers.append("set-cookie", clearBrowserCookieHeader(!requestIsLoopback(request)));
  return response;
}
