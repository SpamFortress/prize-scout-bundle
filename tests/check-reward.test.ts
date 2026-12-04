import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { promoteAgreedRow } from "@/domain/check-reward";
import { capDay } from "@/domain/usage";
import { fsDocumentStore } from "@/server/document-store";
import { agreedContestFacts, resetCheckRewardMemory, rewardSummary, scrubCheckRewards, submitConfirmedFacts } from "@/server/check-reward";

const NOW = new Date("2026-11-28T18:00:00.000Z");
const dirs: string[] = [];

afterEach(() => {
  resetCheckRewardMemory();
  delete process.env.PRIZE_SCOUT_DATA_DIR;
  delete process.env.PRIZE_SCOUT_EARNED_BONUS_SHARE;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function setup() {
  const dir = mkdtempSync(path.join(tmpdir(), "reward-"));
  dirs.push(dir);
  process.env.PRIZE_SCOUT_DATA_DIR = dir;
  process.env.PRIZE_SCOUT_EARNED_BONUS_SHARE = "1";
  const store = fsDocumentStore(dir);
  const day = capDay(NOW);
  return { dir, store, day };
}

async function ageUsers(store: ReturnType<typeof fsDocumentStore>, ids: string[]) {
  const raw = await store.read("check-rewards");
  const doc = JSON.parse(raw || "{}") as { users: Record<string, { firstSeenAt: string }> };
  for (const id of ids) {
    if (doc.users?.[id]) doc.users[id].firstSeenAt = "2026-11-01T00:00:00.000Z";
  }
  await store.write("check-rewards", JSON.stringify(doc));
}

const PAGE = `<!doctype html><html><head><title>Oak table giveaway</title></head><body>
<p>No purchase necessary. Open to legal residents of the United States. Must be 18 years or older. Ends December 31, 2026. One entry per person.</p>
<form action="https://example.com/enter"><input type="email" name="email"><button>Enter</button></form>
</body></html>`;

describe("check rewards", () => {
  it("credits both browsers when a second address confirms the same facts", async () => {
    const { store, day } = setup();
    await store.write("donations", JSON.stringify({ salt: "s", seen: [], records: [], poolSearches: 0, month: "", monthSpendUsd: 0, monthCoveredUsd: 0, coveredDays: { [day]: 9 } }));
    const facts = { endDate: "2026-12-31", eligibility: "United States" };
    const first = await submitConfirmedFacts({ userId: "aaaa", ip: "203.0.113.1", url: "https://example.com/oak", facts, now: NOW, store });
    expect(first.pending).toBe(true);
    await submitConfirmedFacts({ userId: "bbbb", ip: "203.0.113.2", url: "https://example.com/oak", facts, now: NOW, store });
    await ageUsers(store, ["aaaa", "bbbb"]);
    const matched = await submitConfirmedFacts({ userId: "bbbb", ip: "203.0.113.2", url: "https://example.com/oak", facts, now: NOW, store });
    expect(matched.pending).toBe(false);
    const summary = await rewardSummary("aaaa", store);
    expect(summary.pending).toBe(0);
    const agreed = await agreedContestFacts(store);
    const row = promoteAgreedRow(
      { url: "https://example.com/oak", listingGroup: "check", needsChecking: ["endDate", "eligibility"], endIso: "2020-01-01" },
      agreed["https://example.com/oak"],
    );
    expect(row.listingGroup).toBe("verified");
    expect(row.needsChecking).toEqual([]);
    expect(row.endIso).toBe("2026-12-31");
  });

  it("does not treat the same network address as a second person", async () => {
    const { store } = setup();
    const facts = { endDate: "2026-12-31" };
    await submitConfirmedFacts({ userId: "aaaa", ip: "203.0.113.9", url: "https://example.com/same", facts, now: NOW, store });
    await ageUsers(store, ["aaaa", "bbbb"]);
    const second = await submitConfirmedFacts({ userId: "bbbb", ip: "203.0.113.9", url: "https://example.com/same", facts, now: NOW, store });
    expect(second.message).toBe("Thanks — you'll earn credit when someone else confirms this too.");
    expect(second.credited).toBe(false);
  });

  it("accepts a page read that states the same end date, and asks for input when nothing was read", async () => {
    const { store } = setup();
    const empty = await submitConfirmedFacts({ userId: "aaaa", ip: "203.0.113.4", url: "https://example.com/empty", html: "<html><head><title>Empty</title></head><body><p>Hello</p></body></html>", now: NOW, store });
    expect(empty.ok).toBe(true);
    expect(empty.fields.some((field) => field.fact === "endDate")).toBe(true);
    await ageUsers(store, ["aaaa"]);
    const agreed = await submitConfirmedFacts({ userId: "aaaa", ip: "203.0.113.4", url: "https://example.com/oak-page", html: PAGE, facts: { endDate: "2026-12-31" }, now: NOW, store });
    expect(agreed.ok).toBe(true);
    expect(agreed.message).not.toMatch(/not accepted/i);
  });

  it("does not pay a browser that is still in its first day", async () => {
    const { store, day } = setup();
    await store.write("donations", JSON.stringify({ salt: "s", seen: [], records: [], poolSearches: 0, month: "", monthSpendUsd: 0, monthCoveredUsd: 0, coveredDays: { [day]: 9 } }));
    const facts = { eligibility: "United States" };
    await submitConfirmedFacts({ userId: "old", ip: "198.51.100.1", url: "https://example.com/new", facts, now: NOW, store });
    await ageUsers(store, ["old"]);
    const young = await submitConfirmedFacts({ userId: "new", ip: "198.51.100.2", url: "https://example.com/new", facts, now: NOW, store });
    expect(young.credited).toBe(false);
    expect(young.message).toContain("someone else confirms");
  });

  it("does not treat a snippet date as the end date", () => {
    const row = promoteAgreedRow(
      { url: "https://example.com/snippet", listingGroup: "check", needsChecking: ["endDate", "eligibility"], endIso: "2020-01-01" },
      { eligibility: "United States" },
    );
    expect(row.listingGroup).toBe("check");
    expect(row.needsChecking).toEqual(["endDate"]);
    expect(row.endIso).toBe("2020-01-01");
  });

  it("removes a browser's confirmations on delete", async () => {
    const { store } = setup();
    await submitConfirmedFacts({ userId: "aaaa", ip: "203.0.113.8", url: "https://example.com/gone", facts: { eligibility: "United States" }, now: NOW, store });
    await scrubCheckRewards("aaaa", store);
    expect(await rewardSummary("aaaa", store)).toEqual({ earned: 0, pending: 0 });
    const raw = await store.read("check-rewards");
    expect(raw).not.toContain("aaaa");
  });
});
