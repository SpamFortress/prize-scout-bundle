import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { applyStatedEntryFacts, readContributionFacts } from "@/domain/contribution-path";
import { blocksPrefill } from "@/app/design-preview/entries-sample";
import { searchHitRow } from "@/domain/verified-entry";
import { searchVerifiedGiveaways } from "@/server/giveaway-search";

const TEXT = readFileSync(new URL("./fixtures/nra-truck-enter.txt", import.meta.url), "utf8");
const NOW = new Date("2026-11-16T12:00:00.000Z");

describe("NRA truck contribution path", () => {
  it("reads the contribution form, the free mail-in deadlines, and the daily limit", () => {
    const facts = readContributionFacts(TEXT);
    expect(facts.donationPath).toBe(true);
    expect(facts.noContributionRequired).toBe(true);
    expect(facts.mailIn).toBe(true);
    expect(facts.postmarkBy).toBe("1/30/27");
    expect(facts.receivedBy).toBe("2/6/27");
    expect(facts.entryLimit).toMatch(/ten \[10\] entries submitted per day/i);
  });

  it("keeps snippet facts off the end date and refuses to prefill the contribution form", () => {
    const row = applyStatedEntryFacts(
      { ...searchHitRow("https://trucksweepstakes.nra.org/enter", "NRA Win This Truck", TEXT), sponsorPageBlocked: true, endIso: null },
      TEXT,
      true,
    );
    expect(row.rulesNote).toMatch(/Donation path/);
    expect(row.rulesNote).toMatch(/No contribution required/);
    expect(row.rulesNote).toMatch(/From search snippet/);
    expect(row.rulesNote).toMatch(/postmarked by 1\/30\/27/);
    expect(row.rulesNote).toMatch(/received by 2\/6\/27/);
    expect(row.endIso).toBeNull();
    expect(row.rulesNote).not.toMatch(/This contest has ended/);
    expect(blocksPrefill({ title: row.title, status: "", rulesNote: row.rulesNote, freeMethodLabel: row.freeMethodLabel, methods: row.methods, purchaseEntry: false, listingGroup: row.listingGroup })).toBe(true);
  });

  it("uses the search snippet when the official page is blocked", async () => {
    const found = await searchVerifiedGiveaways("truck giveaway", {
      apiKey: "test-key",
      searchUrl: "https://api.search.brave.com/res/v1/web/search",
      maxBraveCalls: 1,
      now: () => NOW,
      lookupImpl: async () => ["93.184.216.34"],
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes("api.search.brave.com")) {
          return Response.json({ web: { results: [{ url: "https://trucksweepstakes.nra.org/enter", title: "NRA Win This Truck", description: TEXT }] } });
        }
        if (url.endsWith("/robots.txt")) return new Response("User-agent: *\nAllow: /\n", { status: 200 });
        return new Response("blocked", { status: 403 });
      },
    });
    const row = found.listings.find((item) => item.url.includes("trucksweepstakes.nra.org"));
    expect(row?.rulesNote).toMatch(/From search snippet/);
    expect(row?.rulesNote).toMatch(/No contribution required/);
    expect(row?.endIso).toBeNull();
    expect(row?.entryLimit).toMatch(/per day/i);
  });
});
