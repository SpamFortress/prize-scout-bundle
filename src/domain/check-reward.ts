import { statedEndIso } from "./dates";
import { observeHtml } from "./interpret";

export const CONFIRM_FACTS = ["endDate", "eligibility", "frequency", "freeEntry", "entryMethod"] as const;
export type ConfirmFact = (typeof CONFIRM_FACTS)[number];

export const FACT_PROMPT: Record<ConfirmFact, string> = {
  endDate: "End date",
  eligibility: "Eligibility",
  frequency: "Entry frequency",
  freeEntry: "Free entry",
  entryMethod: "Entry method",
};

export const CONFIRM_THANKS = "Thanks — you'll earn credit when someone else confirms this too.";

export const CHECKS_PER_BONUS = 3;
export const MAX_EARNED_PER_DAY = 3;
export const WRONG_LIMIT = 3;
export const NEW_ID_MS = 24 * 60 * 60 * 1000;

export function normalizeFact(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Page-stated facts only. A search snippet is not read here. */
export function extractConfirmFacts(html: string, url: string, now = new Date()): Partial<Record<ConfirmFact, string>> {
  const facts: Partial<Record<ConfirmFact, string>> = {};
  const seen = observeHtml(html, url, now);
  if (seen.ok) {
    if (seen.contest.due.proven && seen.contest.due.isoDate) facts.endDate = seen.contest.due.isoDate;
    const rules = seen.contest.rulesFacts;
    if (rules?.eligibilityQuote) facts.eligibility = rules.eligibilityQuote;
    if (rules && rules.frequency !== "unstated") facts.frequency = rules.frequency;
    if (rules?.freeEntryStated) facts.freeEntry = "stated";
    if (seen.contest.formChecked) facts.entryMethod = "form on page";
    return facts;
  }
  const end = statedEndIso(html.replace(/<[^>]+>/g, " "), now);
  if (end) facts.endDate = end;
  return facts;
}

export function cleanFacts(input: Partial<Record<ConfirmFact, string>> | null | undefined): Partial<Record<ConfirmFact, string>> {
  const facts: Partial<Record<ConfirmFact, string>> = {};
  if (!input) return facts;
  for (const fact of CONFIRM_FACTS) {
    const value = input[fact];
    if (typeof value === "string" && normalizeFact(value)) facts[fact] = value.trim();
  }
  return facts;
}

export function sameFacts(left: Partial<Record<ConfirmFact, string>>, right: Partial<Record<ConfirmFact, string>>): boolean {
  const keys = CONFIRM_FACTS.filter((fact) => left[fact] || right[fact]);
  if (keys.length === 0) return false;
  return keys.every((fact) => normalizeFact(left[fact] ?? "") === normalizeFact(right[fact] ?? "") && normalizeFact(left[fact] ?? "").length > 0);
}

export function earnedBonusShare(): number {
  const raw = Number(process.env.PRIZE_SCOUT_EARNED_BONUS_SHARE);
  if (!Number.isFinite(raw) || raw < 0) return 0.5;
  return Math.min(1, raw);
}

export function earnedBudget(coveredSearches: number, share = earnedBonusShare()): number {
  if (coveredSearches < 1 || share <= 0) return 0;
  return Math.floor(coveredSearches * share + 1e-9);
}

const CHECK_CODES = ["endDate", "freeEntry", "eligibility", "entryMethod"] as const;

/** Applies page-agreed facts to a search row. A snippet date is not treated as an end date. */
export function promoteAgreedRow<T extends { url: string; listingGroup?: string; needsChecking?: string[] | null; endIso?: string | null }>(
  row: T,
  facts: Partial<Record<ConfirmFact, string>> | undefined,
): T {
  if (!facts || row.listingGroup === "store" || row.listingGroup === "verified" || row.listingGroup === "directory") return row;
  const checking = Array.isArray(row.needsChecking) ? [...row.needsChecking] : null;
  let endIso = row.endIso ?? null;
  if (facts.endDate && /^\d{4}-\d{2}-\d{2}$/.test(facts.endDate)) {
    endIso = facts.endDate;
    if (checking) {
      const index = checking.indexOf("endDate");
      if (index >= 0) checking.splice(index, 1);
    }
  }
  for (const code of ["freeEntry", "eligibility", "entryMethod"] as const) {
    if (!facts[code] || !checking) continue;
    const index = checking.indexOf(code);
    if (index >= 0) checking.splice(index, 1);
  }
  const covered = checking !== null && checking.length === 0;
  const full = checking === null && CHECK_CODES.every((code) => Boolean(facts[code]));
  if (!covered && !full) return checking ? { ...row, needsChecking: checking, endIso } : row;
  return { ...row, listingGroup: "verified", needsChecking: [], endIso };
}
