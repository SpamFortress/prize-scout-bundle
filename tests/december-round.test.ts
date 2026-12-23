import { describe, expect, it } from "vitest";
import { prize1099Line, prize1099Threshold, sponsor1099Flag } from "@/config/prize-reporting";
import { closingTimeLabel, parseClosingTime } from "@/domain/closing-time";
import { dueUnentered, openQueue, popupNotice } from "@/domain/daily-queue";
import { networkDuplicateHint, NETWORK_DUPLICATE_HINT } from "@/domain/network-duplicates";
import { tallyRows, type PlacementRow } from "@/domain/result-placement";
import { blocksPrefill } from "@/app/design-preview/entries-sample";

const NOW = new Date("2026-12-23T18:00:00.000Z");

function row(partial: PlacementRow): PlacementRow {
  return { prize: "Not stated", endIso: null, listingGroup: "check", rulesNote: "Check the page.", ...partial };
}

describe("junk filter follow-up", () => {
  const rows: PlacementRow[] = [
    row({ url: "https://app.viralsweep.com/sweeps/maunaloa", title: "Mauna Loa Free Trip to Hawaii Sweepstakes" }),
    row({ url: "https://gleam.io/giveaways/1a5bd", title: "Sol-ti Let Yourself Shine Sweepstakes" }),
    row({ url: "https://gleam.io/IH1Op", title: "Gaming PC Giveaway" }),
    row({ url: "https://app.viralsweep.com/sweeps/metapcs", title: "META PCs Custom Gaming PC Giveaway!" }),
    row({ url: "https://woobox.com/pcgs", title: "Enter the PC Gaming Show giveaway now" }),
    row({ url: "https://clxgaming.com/giveaways", title: "CLX x M.RAGE Wuthering Waves AEMEATH Custom PC + Bomber Jacket Giveaway" }),
    row({ url: "https://app.viralsweep.com/sweeps/wyze", title: "Enter to win Wyze Black Friday 2026 prizes!" }),
    row({ url: "https://app.viralsweep.com/sweeps/bdfff9-242329", title: "Win a trip to Hawaii!🌴" }),
    row({ url: "https://sweepstakeslives.com/pc", title: "Latest PC Giveaways & Gaming Computer Contests" }),
    row({ url: "https://www.gamerpower.com/giveaways", title: "108 Free PC Games & Giveaways This Week - Download Now!" }),
    row({ url: "https://www.rafflepress.com/blog/giveaway-copywriting", title: "Giveaway Copywriting: Tips to Write Copy That Converts" }),
    row({ url: "https://hawaiianbros.com/sweepstakes-official-rules", title: "Sweepstakes Official Rules | Hawaiian Bros" }),
    row({ url: "https://www.forbes.com/sites/example/2025/06/01/summer-trip-contests", title: "7 Contests For Free Summer Trips To Orlando, Hawaii And The Caribbean" }),
    row({ url: "https://gleam.io/maui2025/win-a-trip", title: "Win a Trip to Maui 2025" }),
    row({ url: "https://www.freestufftimes.com/win-a-dream-trip-to-hawaii", title: "WIN A DREAM TRIP TO HAWAII" }),
    row({ url: "https://skytechgaming.com/us-giveaways", title: "Skytech Gaming Giveaways" }),
    row({ url: "https://globalpcgiveaway.com/pc-giveaways", title: "PC Giveaways: Win a Free Gaming PC on December 2026" }),
    row({ url: "https://buildmethat.com/giveaway", title: "Best Latest Real Gaming PC Giveaways", prize: "A custom gaming PC", endIso: "2027-01-01" }),
    row({ url: "https://example.com/current-generator-sweepstakes", title: "Current Generator Sweepstakes", snippet: "Ends January 1, 2025.", prize: "A generator" }),
  ];
  const tally = tallyRows(rows, NOW);
  const main = new Set(tally.main.map((item) => item.url));
  const related = new Set(tally.related.map((item) => item.url));

  it("keeps named platform contests and the CLX giveaway in the main list", () => {
    for (const url of [
      "https://app.viralsweep.com/sweeps/maunaloa",
      "https://gleam.io/giveaways/1a5bd",
      "https://gleam.io/IH1Op",
      "https://app.viralsweep.com/sweeps/metapcs",
      "https://woobox.com/pcgs",
      "https://clxgaming.com/giveaways",
      "https://app.viralsweep.com/sweeps/wyze",
      "https://buildmethat.com/giveaway",
    ]) expect(main.has(url), url).toBe(true);
  });

  it("moves bare platform pages, aggregators, how-to posts, and rules-only pages to Related", () => {
    for (const url of [
      "https://app.viralsweep.com/sweeps/bdfff9-242329",
      "https://sweepstakeslives.com/pc",
      "https://www.gamerpower.com/giveaways",
      "https://www.rafflepress.com/blog/giveaway-copywriting",
      "https://hawaiianbros.com/sweepstakes-official-rules",
      "https://www.forbes.com/sites/example/2025/06/01/summer-trip-contests",
      "https://gleam.io/maui2025/win-a-trip",
      "https://www.freestufftimes.com/win-a-dream-trip-to-hawaii",
      "https://skytechgaming.com/us-giveaways",
      "https://globalpcgiveaway.com/pc-giveaways",
    ]) expect(related.has(url), url).toBe(true);
    const snippet = tally.main.find((item) => item.url.includes("current-generator"));
    expect(snippet?.endIso).toBeNull();
    expect(snippet?.rulesNote).not.toMatch(/ended/i);
  });
});

describe("1099 threshold by payment year", () => {
  it("selects $2,000 for 2026 and $2,100 for 2027 and does not invent 2028", () => {
    expect(prize1099Threshold(2026)).toBe(2000);
    expect(prize1099Threshold(2027)).toBe(2100);
    expect(prize1099Threshold(2028)).toBeNull();
    expect(prize1099Line(2027)).toContain("$2,100");
    expect(prize1099Line(2027)).toContain("The IRS adjusts the threshold each year.");
  });

  it("flags a sponsor when that year's stated prizes reach the threshold", () => {
    const rows = [
      { sponsor: "acme.example", arvUsd: 1200, paymentYear: 2027 },
      { sponsor: "acme.example", arvUsd: 1000, paymentYear: 2027 },
      { sponsor: "other.example", arvUsd: 5000, paymentYear: 2027 },
      { sponsor: "acme.example", arvUsd: 5000, paymentYear: 2026 },
    ];
    expect(sponsor1099Flag(rows, "acme.example", 2027)).toMatch(/\$2,200/);
    expect(sponsor1099Flag(rows, "acme.example", 2027)).toMatch(/\$2,100/);
    expect(sponsor1099Flag([{ sponsor: "acme.example", arvUsd: 1500, paymentYear: 2026 }], "acme.example", 2026)).toBeNull();
  });
});

describe("closing time and network duplicates", () => {
  it("reads a stated time and zone and does not invent either", () => {
    expect(parseClosingTime("Ends December 31, 2026 at 11:59 PM ET.")).toEqual({ time: "11:59 PM", zone: "ET" });
    expect(closingTimeLabel(parseClosingTime("Closes at 5:00 PM PT."))).toBe("Closes 5:00 PM PT");
    expect(parseClosingTime("Ends December 31, 2026.")).toEqual({ time: null, zone: null });
    expect(closingTimeLabel(parseClosingTime("Ends December 31, 2026."))).toBeNull();
    expect(parseClosingTime("The prize is a trip.")).toEqual({ time: null, zone: null });
  });

  it("hints when two hosts share a campaign id or the same sponsor, prize, and end", () => {
    const gleam = { url: "https://gleam.io/abc12/contest", title: "Acme contest", prize: "A bike", endIso: "2027-01-01", sponsor: "Acme" };
    const mirror = { url: "https://brand.example/enter", title: "Acme contest", prize: "A bike", endIso: "2027-01-01", sponsor: "Acme" };
    const other = { url: "https://other.example/enter", title: "Other contest", prize: "A hat", endIso: "2027-02-01", sponsor: "Other" };
    expect(networkDuplicateHint(gleam, [gleam, mirror, other])).toBe(NETWORK_DUPLICATE_HINT);
    expect(networkDuplicateHint(other, [gleam, mirror, other])).toBeNull();
    const sameCampaign = { url: "https://widget.example/enter?campaign=abc12", title: "Mirror", prize: null, endIso: null };
    expect(networkDuplicateHint(gleam, [gleam, sameCampaign])).toBe(NETWORK_DUPLICATE_HINT);
  });
});

describe("open unentered queue", () => {
  const daily = { id: "daily", url: "https://example.com/daily", title: "Daily contest", entryClock: "calendar_day" as const, entryLimit: "Once daily", rulesTimeZone: { iana: "America/Los_Angeles", assumed: false }, methods: ["free" as const], status: "Daily" };
  const paid = { id: "paid", url: "https://example.com/paid", title: "Paid contest", entryClock: "calendar_day" as const, methods: ["paid" as const], purchaseEntry: true, status: "Paid" };
  const donation = { id: "donation", url: "https://example.com/donation", title: "Donation contest", entryClock: "calendar_day" as const, methods: ["free" as const], rulesNote: "Donation path", status: "Donation" };
  const once = { id: "once", url: "https://example.com/once", title: "One entry", entryClock: "once" as const, methods: ["free" as const], status: "Once" };

  it("keeps due free daily rows and drops paid, donation, and already-entered rows", () => {
    const now = new Date("2026-12-23T20:00:00.000Z");
    const due = dueUnentered([daily, paid, donation, once], { daily: "2026-12-22T20:00:00.000Z" }, now);
    expect(due.map((item) => item.id)).toEqual(["daily"]);
    expect(dueUnentered([daily], { daily: "2026-12-23T18:00:00.000Z" }, now).map((item) => item.id)).toEqual([]);
    expect(blocksPrefill({ title: donation.title, status: donation.status, rulesNote: donation.rulesNote, methods: donation.methods, listingGroup: "check" })).toBe(true);
  });

  it("caps the open batch and reports a blocked pop-up", () => {
    const rows = Array.from({ length: 10 }, (_, index) => ({ ...daily, id: `d${index}`, url: `https://example.com/d${index}` }));
    expect(openQueue(rows)).toHaveLength(8);
    expect(popupNotice(2, 1, 3)).toMatch(/blocked 1 tab/);
    expect(popupNotice(2, 1, 3)).toMatch(/Nothing was submitted/);
  });
});
