export const NOT_STATED_IN_RULES = "Not stated in rules";

/** Fixture rules text. Not a live contest. */
export const FIXTURE_STATED_RULES = [
  "No purchase necessary.",
  "Limit one (1) entry per person per day.",
  "The winner will be notified by email within fourteen (14) days of the drawing.",
  "The potential winner must respond within five (5) days of notification or the prize will be forfeited.",
  "Winners are responsible for all taxes.",
].join(" ");

/** Same fixture with the winner-notification sentence removed. */
export const FIXTURE_NO_NOTICE = [
  "No purchase necessary.",
  "Limit one (1) entry per person per week.",
  "The potential winner must claim the prize within ten (10) days.",
  "Winners are responsible for all taxes.",
].join(" ");

export interface RulesQuotes {
  entryFrequency: string;
  winnerNotice: string;
  claimDeadline: string;
}

export interface SavedRulesLines extends RulesQuotes {
  /** When the rules text was read. */
  readAt: string;
  rulesUrl: string | null;
}

function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/** Verbatim rules sentences. A missing sentence stays "Not stated in rules". Nothing is paraphrased. */
export function quoteRulesLines(text: string): RulesQuotes {
  const lines = sentences(text);
  const frequency = lines.find((line) => /\b(?:entr(?:y|ies)|enter)\b/i.test(line) && /\b(?:per\s+day|per\s+week|once\s+(?:per\s+|a\s+)?day|once\s+(?:per\s+|a\s+)?week|daily|weekly|one\s+entry|limit\s+of\s+\d+|only\s+one\s+entry|single\s+entry|\d+\s+entries)\b/i.test(line)) ?? null;
  const notice = lines.find((line) => /\bwinners?\b/i.test(line) && /\b(?:notif(?:y|ied|ication)|contact(?:ed)?|announc(?:e|ed)|by\s+e-?mail|by\s+mail|by\s+phone|telephone)\b/i.test(line)) ?? null;
  const claim = lines.find((line) => /\b(?:claim(?:ed|ing)?|respond|response|affidavit)\b/i.test(line) && /\b(?:within|deadline|\d+\s+days|\d+\s+hours|claim\s+by|respond\s+by)\b/i.test(line)) ?? null;
  return {
    entryFrequency: frequency ?? NOT_STATED_IN_RULES,
    winnerNotice: notice ?? NOT_STATED_IN_RULES,
    claimDeadline: claim ?? NOT_STATED_IN_RULES,
  };
}

export const VIRALSWEEP_IP_WARNING = "If someone else in your home already entered, your entry may not count.";

/** True when the entry page or the rules page is hosted on ViralSweep. */
export function savedRulesFromText(text: string, readAt: string, rulesUrl: string | null): SavedRulesLines {
  return { ...quoteRulesLines(text), readAt, rulesUrl };
}

export function isViralSweepHost(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return host === "viralsweep.com" || host.endsWith(".viralsweep.com");
  } catch {
    return false;
  }
}
