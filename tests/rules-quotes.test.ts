import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIXTURE_NO_NOTICE, FIXTURE_STATED_RULES, isViralSweepHost, NOT_STATED_IN_RULES, quoteRulesLines, VIRALSWEEP_IP_WARNING } from "@/domain/rules-quotes";

const stated = readFileSync(path.join(process.cwd(), "tests/fixtures/rules-stated.txt"), "utf8");
const missingNotice = readFileSync(path.join(process.cwd(), "tests/fixtures/rules-no-notice.txt"), "utf8");

describe("verbatim rules lines", () => {
  it("keeps the three official sentences and does not paraphrase them", () => {
    expect(stated.trim()).toBe(FIXTURE_STATED_RULES);
    const lines = quoteRulesLines(stated);
    expect(lines.entryFrequency).toBe("Limit one (1) entry per person per day.");
    expect(lines.winnerNotice).toBe("The winner will be notified by email within fourteen (14) days of the drawing.");
    expect(lines.claimDeadline).toBe("The potential winner must respond within five (5) days of notification or the prize will be forfeited.");
    expect(lines.entryFrequency).not.toBe("Once daily");
    expect(lines.winnerNotice).not.toMatch(/30/);
  });

  it("leaves the notification line as not stated when the rules omit it", () => {
    expect(missingNotice.trim()).toBe(FIXTURE_NO_NOTICE);
    const lines = quoteRulesLines(missingNotice);
    expect(lines.entryFrequency).toBe("Limit one (1) entry per person per week.");
    expect(lines.winnerNotice).toBe(NOT_STATED_IN_RULES);
    expect(lines.claimDeadline).toBe("The potential winner must claim the prize within ten (10) days.");
  });

  it("does not invent a sentence the rules never wrote", () => {
    const lines = quoteRulesLines("No purchase necessary. Open to legal residents of the United States. Winners are responsible for all taxes.");
    expect(lines.entryFrequency).toBe(NOT_STATED_IN_RULES);
    expect(lines.winnerNotice).toBe(NOT_STATED_IN_RULES);
    expect(lines.claimDeadline).toBe(NOT_STATED_IN_RULES);
  });
});

describe("ViralSweep shared-IP warning", () => {
  it("matches ViralSweep hosts and leaves other hosts alone", () => {
    expect(VIRALSWEEP_IP_WARNING).toBe("If someone else in your home already entered, your entry may not count.");
    expect(isViralSweepHost("https://app.viralsweep.com/sweeps/fixture")).toBe(true);
    expect(isViralSweepHost("https://www.viralsweep.com/rules/fixture")).toBe(true);
    expect(isViralSweepHost("https://example.com/enter")).toBe(false);
    expect(isViralSweepHost("https://gleam.io/abc/rules")).toBe(false);
    expect(isViralSweepHost(null)).toBe(false);
    const entry = "https://example.com/enter";
    const rules = "https://viralsweep.com/rules/fixture";
    expect(isViralSweepHost(entry) || isViralSweepHost(rules)).toBe(true);
    expect(isViralSweepHost("https://example.com/enter") || isViralSweepHost("https://example.com/rules")).toBe(false);
  });
});
