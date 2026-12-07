import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { blocksPrefill } from "@/app/design-preview/entries-sample";
import { tallyRows, type PlacementRow } from "@/domain/result-placement";

const NOW = new Date("2026-12-07T18:00:00.000Z");

function load(): { now: Date; rows: PlacementRow[] } {
  const parsed = JSON.parse(readFileSync(path.join(process.cwd(), "tests/fixtures/saved-search-hawaii.json"), "utf8")) as { now: string; listings: PlacementRow[] };
  return { now: new Date(parsed.now), rows: parsed.listings };
}

describe("related placement", () => {
  const { rows } = load();
  const tally = tallyRows(rows, NOW);
  const related = new Set(tally.related.map((row) => row.url));
  const main = tally.main.map((row) => row.url);

  it("moves list articles, hubs, past years, and bare platform pages to Related", () => {
    expect(related.has("https://www.forbes.com/sites/example/2025/06/01/summer-trip-contests")).toBe(true);
    expect(related.has("https://gleam.io/maui2025/win-a-trip")).toBe(true);
    expect(related.has("https://app.viralsweep.com/sweeps/bare")).toBe(true);
    expect(related.has("https://www.freestufftimes.com/win-a-dream-trip-to-hawaii")).toBe(true);
    expect(related.has("https://skytechgaming.com/us-giveaways")).toBe(true);
    expect(related.has("https://globalpcgiveaway.com/pc-giveaways")).toBe(true);
    expect(tally.related.every((row) => row.rulesNote !== "This contest has ended.")).toBe(true);
  });

  it("keeps a real contest, a platform page with a prize, and a hub that states a prize and an end", () => {
    expect(main).toContain("https://www.honda.com/generator-sweepstakes");
    expect(main).toContain("https://gleam.io/g4n7/honda-generator");
    expect(main).toContain("https://buildmethat.com/giveaway");
    expect(main.indexOf("https://www.honda.com/generator-sweepstakes")).toBeLessThan(main.indexOf("https://buildmethat.com/giveaway"));
    expect(main.indexOf("https://www.honda.com/generator-sweepstakes")).toBeLessThan(main.indexOf("https://gleam.io/g4n7/honda-generator"));
  });

  it("does not mark a snippet date or a title year as Ended", () => {
    const gleam = tally.related.find((row) => row.url.includes("maui2025"));
    const snippet = tally.main.find((row) => row.url.includes("current-generator"));
    expect(gleam?.endIso).toBeNull();
    expect(gleam?.rulesNote).not.toMatch(/ended/i);
    expect(snippet?.endIso).toBeNull();
    expect(snippet?.rulesNote).not.toMatch(/This contest has ended/);
    expect(tally.hidden.map((row) => row.url)).toEqual(["https://example.com/old-contest"]);
  });

  it("ranks verified free rows, then contribution rows, then a stated prize and end", () => {
    expect(main[0]).toBe("https://www.honda.com/generator-sweepstakes");
    expect(main[1]).toBe("https://www.nraexample.org/truck");
    expect(main[2]).toBe("https://buildmethat.com/giveaway");
    const donation = rows.find((row) => row.url.includes("nraexample"));
    expect(donation?.rulesNote).toMatch(/Donation path/);
    expect(donation?.rulesNote).toMatch(/No contribution required/);
    expect(blocksPrefill({
      title: donation?.title ?? "",
      status: "",
      rulesNote: donation?.rulesNote ?? undefined,
      freeMethodLabel: donation?.freeMethodLabel ?? undefined,
      methods: ["free"],
      purchaseEntry: false,
      listingGroup: "verified",
    })).toBe(true);
    expect(main.indexOf("https://www.nraexample.org/truck")).toBeLessThan(main.indexOf("https://gleam.io/g4n7/honda-generator"));
  });
});
