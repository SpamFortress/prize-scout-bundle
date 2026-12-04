import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { afterEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/me/delete/route";
import { fsDocumentStore, d1DocumentStore, readFsDocument } from "@/server/document-store";
import { deleteBrowserData, deletionConfirmOk } from "@/server/delete-user";
import { resetRateLimitForTests } from "@/server/rate-limit";
import { userDocKey } from "@/server/user-scope";

const dirs: string[] = [];
const flares: Miniflare[] = [];

afterEach(async () => {
  delete process.env.PRIZE_SCOUT_RATE_TEST_LIMIT;
  delete process.env.PRIZE_SCOUT_DATA_DIR;
  resetRateLimitForTests();
  for (const flare of flares.splice(0)) await flare.dispose();
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function seed(dir: string) {
  const store = fsDocumentStore(dir);
  return store;
}

describe("delete my data", () => {
  it("requires DELETE for the owner id and then clears that id without dropping another browser", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "delete-"));
    dirs.push(dir);
    process.env.PRIZE_SCOUT_DATA_DIR = dir;
    const store = seed(dir);
    await store.write(userDocKey("owner", "usage"), "{\"days\":{}}");
    await store.write(userDocKey("owner", "cache"), "{\"day\":\"2026-11-28\",\"queries\":{}}");
    await store.write(userDocKey("owner", "saved"), "[]");
    await store.write(userDocKey("owner", "entries"), "[]");
    await store.write(userDocKey("owner", "profile"), "{}");
    await store.write(userDocKey("owner", "checks"), "[]");
    await store.write(userDocKey("owner", "pairing"), "{\"token\":\"abc\"}\n");
    await store.write(userDocKey("owner", "bonus"), "{\"code\":\"ABCD-2345\",\"grants\":[{\"remaining\":3,\"expiresAt\":null}]}");
    await store.write("addon-checks", "[{\"url\":\"https://example.com/a\"}]");
    await store.write("addon-pairing", "{\"token\":\"legacy\"}\n");
    await store.write("usage", "{\"days\":{}}");
    await store.write(userDocKey("abc123", "saved"), "[\"keep\"]");
    await store.write("claim-codes", JSON.stringify({ codes: { "ABCD-2345": "owner", "WXYZ-2345": "abc123" } }));
    await store.write(
      "donations",
      JSON.stringify({
        salt: "s",
        seen: ["m1"],
        records: [
          { messageId: "m1", at: "2026-11-28T00:00:00.000Z", amount: "5.00", currency: "USD", searches: 200, donorSearches: 100, poolSearches: 100, matched: true, browserId: "owner", emailHash: "hash", codes: ["ABCD-2345"] },
          { messageId: "m2", at: "2026-11-28T00:00:00.000Z", amount: "2.00", currency: "USD", searches: 80, donorSearches: 0, poolSearches: 80, matched: false, browserId: "abc123", emailHash: null, codes: ["WXYZ-2345"] },
        ],
        poolSearches: 12,
        month: "2026-11",
        monthSpendUsd: 1,
        monthCoveredUsd: 0.5,
      }),
    );
    expect(deletionConfirmOk("owner", "delete")).toBe(false);
    expect(deletionConfirmOk("owner", "DELETE")).toBe(true);
    expect(deletionConfirmOk("abc123", "delete")).toBe(true);

    const refused = await POST(new Request("http://127.0.0.1/api/me/delete", { method: "POST", body: JSON.stringify({ confirm: "delete" }) }));
    expect(refused.status).toBe(400);
    expect(await store.read(userDocKey("owner", "saved"))).toBe("[]");

    const accepted = await POST(new Request("http://127.0.0.1/api/me/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: "DELETE" }) }));
    expect(accepted.status).toBe(200);
    expect(accepted.headers.get("set-cookie")).toContain("ps_id=");
    expect(accepted.headers.get("set-cookie")).toContain("Max-Age=0");
    for (const kind of ["usage", "cache", "saved", "entries", "profile", "checks", "pairing", "bonus"] as const) {
      expect(await store.read(userDocKey("owner", kind))).toBeNull();
    }
    expect(await store.read("addon-checks")).toBeNull();
    expect(await store.read("addon-pairing")).toBeNull();
    expect(await store.read("usage")).toBeNull();
    expect(await store.read(userDocKey("abc123", "saved"))).toBe("[\"keep\"]");
    const claims = JSON.parse((await store.read("claim-codes")) || "{}") as { codes: Record<string, string> };
    expect(claims.codes["ABCD-2345"]).toBeUndefined();
    expect(claims.codes["WXYZ-2345"]).toBe("abc123");
    const ledger = JSON.parse((await store.read("donations")) || "{}") as { poolSearches: number; records: Array<{ messageId: string; amount: string; browserId: string | null }> };
    expect(ledger.poolSearches).toBe(12);
    expect(ledger.records.find((row) => row.messageId === "m1")).toMatchObject({ amount: "5.00", browserId: null });
    expect(ledger.records.find((row) => row.messageId === "m2")?.browserId).toBe("abc123");
    expect(readFsDocument(dir, userDocKey("owner", "bonus"))).toBeNull();
  });

  it("rate limits the delete route", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "delete-rate-"));
    dirs.push(dir);
    process.env.PRIZE_SCOUT_DATA_DIR = dir;
    process.env.PRIZE_SCOUT_RATE_TEST_LIMIT = "2";
    resetRateLimitForTests();
    const headers = { "content-type": "application/json", "x-forwarded-for": "203.0.113.9" };
    const first = await POST(new Request("http://127.0.0.1/api/me/delete", { method: "POST", headers, body: JSON.stringify({ confirm: "DELETE" }) }));
    const second = await POST(new Request("http://127.0.0.1/api/me/delete", { method: "POST", headers, body: JSON.stringify({ confirm: "DELETE" }) }));
    const third = await POST(new Request("http://127.0.0.1/api/me/delete", { method: "POST", headers, body: JSON.stringify({ confirm: "DELETE" }) }));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(third.status).toBe(429);
  });

  it("removes the same documents from local D1", async () => {
    const flare = new Miniflare(convertV4MiniflareOptions({
      modules: true,
      script: "export default { async fetch() { return new Response('ok'); } };",
      d1Databases: { PRIZE_SCOUT_DB: "local-d1" },
      compatibilityDate: "2026-11-01",
    }));
    flares.push(flare);
    const db = await flare.getD1Database("PRIZE_SCOUT_DB");
    await db.prepare("CREATE TABLE app_documents (key TEXT PRIMARY KEY, value TEXT NOT NULL)").run();
    const store = d1DocumentStore(db);
    const id = "abc123abc123abc123abc123abc123ab";
    await store.write(userDocKey(id, "cache"), "{}");
    await store.write(userDocKey(id, "checks"), "[]");
    await store.write(userDocKey(id, "bonus"), "{\"grants\":[{\"remaining\":2}]}");
    await store.write("claim-codes", JSON.stringify({ codes: { "ABCD-2345": id } }));
    await store.write("donations", JSON.stringify({ salt: "s", seen: [], records: [{ messageId: "m", amount: "1.00", browserId: id }], poolSearches: 3, month: "", monthSpendUsd: 0, monthCoveredUsd: 0 }));
    await store.write(userDocKey("owner", "saved"), "keep");
    expect(deletionConfirmOk(id, "delete")).toBe(true);
    await deleteBrowserData(id, store);
    expect(await store.read(userDocKey(id, "cache"))).toBeNull();
    expect(await store.read(userDocKey(id, "checks"))).toBeNull();
    expect(await store.read(userDocKey(id, "bonus"))).toBeNull();
    expect(await store.read(userDocKey("owner", "saved"))).toBe("keep");
    const claims = JSON.parse((await store.read("claim-codes")) || "{}") as { codes: Record<string, string> };
    expect(claims.codes["ABCD-2345"]).toBeUndefined();
    const ledger = JSON.parse((await store.read("donations")) || "{}") as { poolSearches: number; records: Array<{ amount: string; browserId: string | null }> };
    expect(ledger.poolSearches).toBe(3);
    expect(ledger.records[0]).toMatchObject({ amount: "1.00", browserId: null });
  });
});
