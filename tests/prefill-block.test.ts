import { describe, expect, it } from "vitest";
import { ENTRY_SAMPLES, blocksPrefill, enterMode } from "@/app/design-preview/entries-sample";
import { fillPrizeScoutForm, PAID_DONATION_NOTE, pageHasPaidDonationOrOrder } from "@/domain/prefill";
import { observeHtml } from "@/domain/interpret";
import { addSavedContest, requestAutofill, runAutomationCheckpoint, runRulesCheckpoint } from "@/domain/selected";

const NOW = new Date("2026-11-06T12:00:00Z");

describe("paid and donation prefill block", () => {
  it("treats a free method beside a paid, donation, contribution, or order path as not fillable", () => {
    expect(fillPrizeScoutForm.toString()).toContain("donat");
    expect(fillPrizeScoutForm.toString()).not.toContain("pageHasPaidDonationOrOrder");
    expect(pageHasPaidDonationOrOrder("No purchase necessary. Ends March 1, 2027.")).toBe(false);
    expect(pageHasPaidDonationOrOrder("No purchase necessary. Purchase entries get 5x. Mail-in is free.")).toBe(true);
    expect(pageHasPaidDonationOrOrder("Donation drawing. A free entry method is in the rules.")).toBe(true);
    expect(pageHasPaidDonationOrOrder("A contribution form is on this page. No purchase necessary.")).toBe(true);
    expect(pageHasPaidDonationOrOrder("Orders earn an entry. No purchase necessary.")).toBe(true);
    const chair = ENTRY_SAMPLES.find((item) => item.id === "chair");
    expect(chair).toBeTruthy();
    if (!chair) return;
    expect(enterMode(chair)).toBe("prefill");
    const mixed = { ...chair, methods: ["free", "paid"] as Array<"free" | "paid"> };
    expect(blocksPrefill(mixed)).toBe(true);
    expect(enterMode(mixed)).toBe("needs_you");
    const donation = { ...chair, methods: ["free"] as Array<"free" | "paid">, rulesNote: "Donation option on the page." };
    expect(enterMode(donation)).toBe("needs_you");
    expect(blocksPrefill(donation) && PAID_DONATION_NOTE).toBe(PAID_DONATION_NOTE);
    const openOnly = { ...mixed, url: "https://woobox.com/free-and-paid" };
    expect(enterMode(openOnly)).toBe("open_only");
  });

  it("makes the app filler refuse a donation page and a mixed paid page", () => {
    const donationHtml = `<!doctype html><html><head><title>Charity drawing</title>
<meta name="description" content="No purchase necessary. A donation is optional. Open to legal residents of the United States.">
</head><body>
<p>No purchase necessary. A donation is optional. Open to legal residents of the United States. Must be 18 years or older. Ends December 31, 2026. One entry per person.</p>
<a href="https://example.com/official-rules">Official Rules</a>
<form><input type="email" name="email"><button type="submit">Enter</button></form>
</body></html>`;
    const seen = observeHtml(donationHtml, "https://example.com/donate", NOW);
    expect(seen.ok).toBe(true);
    if (!seen.ok) return;
    const added = addSavedContest([], [], seen.contest, NOW);
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    let prepared = runRulesCheckpoint(added.saved[0], { country: "US", state: null, age: 21 }, NOW);
    prepared = runAutomationCheckpoint(prepared, NOW);
    const refused = requestAutofill(prepared, NOW);
    expect(refused.ok).toBe(false);
    if (refused.ok) return;
    expect(refused.error).toBe(PAID_DONATION_NOTE);

    const mixedHtml = `<!doctype html><html><head><title>Mixed drawing</title>
<meta name="description" content="No purchase necessary. Purchase entries are also offered.">
</head><body>
<p>No purchase necessary. Purchase entries are also offered. Open to legal residents of the United States. Must be 18 years or older. Ends December 31, 2026. One entry per person.</p>
<a href="https://example.com/official-rules">Official Rules</a>
<form><input type="email" name="email"><button type="submit">Enter</button></form>
</body></html>`;
    const mixedSeen = observeHtml(mixedHtml, "https://example.com/mixed", NOW);
    expect(mixedSeen.ok).toBe(true);
    if (!mixedSeen.ok) return;
    const mixedAdded = addSavedContest([], [], mixedSeen.contest, NOW);
    expect(mixedAdded.ok).toBe(true);
    if (!mixedAdded.ok) return;
    let mixedPrepared = runRulesCheckpoint(mixedAdded.saved[0], { country: "US", state: null, age: 21 }, NOW);
    mixedPrepared = runAutomationCheckpoint(mixedPrepared, NOW);
    const mixedRefused = requestAutofill(mixedPrepared, NOW);
    expect(mixedRefused.ok).toBe(false);
    if (mixedRefused.ok) return;
    expect(mixedRefused.error).toBe(PAID_DONATION_NOTE);
  });
});
