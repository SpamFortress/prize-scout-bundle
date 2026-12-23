import { isAggregatorHost, isCountOfContests } from "./result-quality";
import { hiddenFromDefaultResults } from "./result-visibility";
import { isGiveawayPlatformHost, isPressCopy } from "./search-yield";

/** Bump when placement or ranking changes. The same-day search cache stores this and drops on a mismatch. */
export const LIST_VERSION = "2026-12-23.1";

export interface PlacementRow {
  url: string;
  title: string;
  snippet?: string;
  prize?: string | null;
  endIso?: string | null;
  end?: string | null;
  rulesNote?: string;
  listingGroup?: string | null;
  placement?: "main" | "related" | string;
  freeMethodLabel?: string | null | undefined;
  sponsorPageBlocked?: boolean;
  needsChecking?: readonly string[] | null;
  rulesUrl?: string | null;
  formVerified?: boolean;
  sponsor?: string | null;
}

function dated(row: PlacementRow): string | null {
  const value = row.endIso ?? row.end ?? null;
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

/** A prize the page stated. "Not stated" is not a prize. The title is not used as a prize. */
export function prizeStated(prize: string | null | undefined): boolean {
  const text = (prize ?? "").replace(/\s+/g, " ").trim();
  if (!text) return false;
  if (/not stated/i.test(text)) return false;
  if (/did not include a short description/i.test(text)) return false;
  return true;
}

export function endStated(row: PlacementRow): boolean {
  return dated(row) !== null;
}

/** A year written in the title or URL that is already over. Snippet dates are ignored. */
export function pastYearNamed(url: string, title: string, now: Date): boolean {
  const current = now.getUTCFullYear();
  const years = [...`${title}\n${url}`.matchAll(/\b(?:19|20)\d{2}\b/g)].map((match) => Number(match[0]));
  return years.some((year) => year < current);
}

function numberedRoundup(title: string): boolean {
  return isCountOfContests(title) || /\blist of\b/i.test(title);
}

function hubTitle(title: string): boolean {
  if (/\bbest\b/i.test(title) && /\b(?:giveaways|sweepstakes|contests)\b/i.test(title)) return true;
  if (/\b(?:giveaways|contests)\b/i.test(title)) return true;
  if (/\bthis week\b/i.test(title) && /\bgiveaways?\b/i.test(title)) return true;
  return /\b(?:giveaways|sweepstakes|contests)\s*:/i.test(title);
}

/** A plural giveaway index such as /giveaways or /us-giveaways. One contest at /giveaway is not an index. */
export function isGiveawayIndexPath(url: string): boolean {
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "").toLowerCase() || "/";
    return /^\/(?:[a-z]{2}-)?giveaways$/.test(path);
  } catch {
    return false;
  }
}

function listingHub(row: PlacementRow): boolean {
  if (isAggregatorHost(row.url) || hubTitle(row.title)) return true;
  return isGiveawayIndexPath(row.url) && /\bgiveaways\b/i.test(row.title);
}

const GENERIC_TITLE_WORDS = new Set(["win", "a", "an", "the", "trip", "to", "hawaii", "free", "vacation", "prize", "prizes", "enter", "now", "and", "for", "of", "your", "black", "friday"]);

/** A title that names a contest, brand, or giveaway, not only a generic prize phrase. */
export function namesSpecificContest(title: string): boolean {
  if (/^(?:sweepstakes|giveaway|contest)$/i.test(title.replace(/[^\w\s]/g, " ").trim())) return false;
  if (/\b(?:sweepstakes|giveaway|contest)\b/i.test(title) && title.replace(/[^\w\s-]/g, " ").trim().split(/\s+/).length >= 2) {
    const words = title.replace(/[^\w\s-]/g, " ").trim().split(/\s+/).filter(Boolean);
    const content = words.filter((word) => !GENERIC_TITLE_WORDS.has(word.toLowerCase()) && !/^(?:sweepstakes|giveaway|contest|official|rules)$/i.test(word));
    if (content.length > 0) return true;
  }
  const tokens = title.replace(/[^\w\s-]/g, " ").split(/\s+/).filter(Boolean);
  return tokens.some((word) => /^[A-Z]/.test(word) && !GENERIC_TITLE_WORDS.has(word.toLowerCase()) && !/^(?:Win|Enter|The|A|An|To|Free|Trip|Hawaii|Prize|Prizes)$/.test(word));
}

function statesSponsorOrRules(row: PlacementRow): boolean {
  const blob = `${row.sponsor ?? ""}\n${row.rulesNote ?? ""}\n${row.snippet ?? ""}\n${row.rulesUrl ?? ""}`;
  return /\bsponsored by\b|\bofficial rules\b|\bsponsor\b/i.test(blob) || Boolean(row.rulesUrl);
}

/** A platform page with a generic title and no sponsor, rules, or end date. */
export function barePlatformPage(row: PlacementRow): boolean {
  if (!isGiveawayPlatformHost(row.url)) return false;
  if (endStated(row) || statesSponsorOrRules(row)) return false;
  if (namesSpecificContest(row.title)) return false;
  return true;
}

function howToArticle(row: PlacementRow): boolean {
  const where = `${row.url} ${row.title}`;
  return /\b(?:how-?\s*to|copywriting|tips to write|blog)\b/i.test(where) || /\/blog\//i.test(row.url);
}

function rulesOnlyPage(row: PlacementRow): boolean {
  if (!/\bofficial rules\b/i.test(row.title)) return false;
  if (prizeStated(row.prize)) return false;
  if (row.formVerified === true) return false;
  return true;
}

function singlePrizeAndEnd(row: PlacementRow): boolean {
  return prizeStated(row.prize) && endStated(row);
}

/**
 * Related, not hidden: roundups, listing hubs, past years in the title or URL, and platform
 * pages with no prize and no end. A platform page with a prize stays in the main list.
 * A hub that states one prize and an end date stays in the main list.
 * This does not set an end date and does not mark a row ended.
 */
export function finalPlacement(row: PlacementRow, now: Date): "main" | "related" {
  if (pastYearNamed(row.url, row.title, now)) return "related";
  if (numberedRoundup(row.title)) return "related";
  if (isAggregatorHost(row.url)) return "related";
  if (howToArticle(row) || rulesOnlyPage(row)) return "related";
  if (barePlatformPage(row)) return "related";
  if (isGiveawayPlatformHost(row.url) && (namesSpecificContest(row.title) || prizeStated(row.prize) || endStated(row) || statesSponsorOrRules(row))) return "main";
  if (row.listingGroup === "verified") return "main";
  if (listingHub(row)) return singlePrizeAndEnd(row) ? "main" : "related";
  if (row.placement === "related") return "related";
  return "main";
}

/** Donation or contribution wording. The tag itself is left unchanged. */
export function contributionPath(row: Pick<PlacementRow, "rulesNote" | "freeMethodLabel">): boolean {
  const blob = `${row.rulesNote ?? ""}\n${row.freeMethodLabel ?? ""}`;
  return /\bdonation path\b/i.test(blob) || /\bcontribut(?:e|es|ed|ing|ion|ions)\b/i.test(blob);
}

function endedNote(row: PlacementRow): boolean {
  return /This contest has ended/i.test(row.rulesNote ?? "");
}

/** 0 verified free, 1 verified contribution, 2 prize-and-end free, 3 prize-and-end contribution, 4 other free, 5 other contribution, 6 ended. */
export function mainListRank(row: PlacementRow, now: Date = new Date()): number {
  const donation = contributionPath(row) ? 1 : 0;
  if (isPressCopy(row.url, row.title, `${row.snippet ?? ""} ${row.rulesNote ?? ""}`)) return 4 + donation;
  if (row.sponsorPageBlocked || (row.needsChecking && row.needsChecking.length > 0)) {
    const band = row.listingGroup === "verified" ? 0 : singlePrizeAndEnd(row) ? 2 : 4;
    return band + donation;
  }
  if (endedNote(row)) return 6;
  const iso = dated(row);
  if (iso && iso < now.toISOString().slice(0, 10)) return 6;
  if (row.listingGroup === "verified") return donation;
  if (singlePrizeAndEnd(row)) return 2 + donation;
  return 4 + donation;
}

export function placeRows<T extends PlacementRow>(rows: readonly T[], now: Date): T[] {
  return rows.map((row) => ({ ...row, placement: finalPlacement(row, now) }));
}

export interface RowTally<T> {
  main: T[];
  related: T[];
  hidden: T[];
}

/** Hidden stays hidden. The new cases are Related. Main keeps verified, then prize and end, then the rest. */
export function tallyRows<T extends PlacementRow>(rows: readonly T[], now: Date): RowTally<T> {
  const indexed = rows.map((row, index) => ({ row: { ...row, placement: finalPlacement(row, now) } as T, index }));
  const hidden: Array<{ row: T; index: number }> = [];
  const related: Array<{ row: T; index: number }> = [];
  const main: Array<{ row: T; index: number }> = [];
  for (const item of indexed) {
    if (hiddenFromDefaultResults(item.row)) hidden.push(item);
    else if (item.row.placement === "related") related.push(item);
    else main.push(item);
  }
  main.sort((left, right) => mainListRank(left.row, now) - mainListRank(right.row, now) || left.index - right.index);
  return { main: main.map((item) => item.row), related: related.map((item) => item.row), hidden: hidden.map((item) => item.row) };
}
