import { sha256Hex } from "./sha256";

export const PAUSE_LINE = "Search is paused right now";

export const DEFAULT_COST_USD = 0.005;
export const DEFAULT_LOW_CREDIT_USD = 2;
export const DEFAULT_DAILY_CAP = 25;
export const DEFAULT_FREE_DAILY_CAP = 10;
export const DEFAULT_CAP_TIMEZONE = "America/Los_Angeles";
/** Zone used by usage files written before the Pacific switch. */
export const LEGACY_CAP_TIMEZONE = "America/Boise";
export const CAP_RESET = "Resets at midnight Pacific.";
export const CAP_LINE = "You've used today's free searches. They reset at midnight Pacific.";

/** Words shown in the search field. The total is free plus bonus. Pool searches do not add to that number; they only keep the label from saying out. */
export function allowanceText(freeLeft: number, bonus: number, poolLeft: number): { text: string; tip: string; out: boolean } {
  const free = Math.max(0, Math.floor(freeLeft));
  const extra = Math.max(0, Math.floor(bonus));
  const pool = Math.max(0, Math.floor(poolLeft));
  if (free === 0 && extra === 0 && pool === 0) return { text: "Out of searches", tip: "", out: true };
  const total = free + extra;
  const text = total === 1 ? "1 search left" : `${total} searches left`;
  const tip = extra > 0 ? `${free} free today · ${extra} bonus` : `${free} free today`;
  return { text, tip, out: false };
}

/** Dollars of search cost that one dollar of tips covers. */
export function searchesPerDollar(costPerRequestUsd: number): number {
  if (!(costPerRequestUsd > 0)) return 0;
  return Math.floor(1 / costPerRequestUsd + 1e-9);
}

export function remainingCreditUsd(startingUsd: number, braveRequests: number, costPerRequestUsd: number): number {
  const raw = startingUsd - braveRequests * costPerRequestUsd;
  return Math.round(raw * 10000) / 10000;
}

export function searchesLeft(remainingUsd: number, costPerRequestUsd: number): number {
  if (!(costPerRequestUsd > 0) || remainingUsd <= 0) return 0;
  return Math.floor(remainingUsd / costPerRequestUsd + 1e-9);
}

/** Low once remaining credit is under the threshold. */
export function creditIsLow(remainingUsd: number, thresholdUsd: number): boolean {
  return remainingUsd < thresholdUsd;
}

export function creditExhausted(remainingUsd: number): boolean {
  return remainingUsd <= 0;
}

export function dailyCapReached(searchesToday: number, cap: number): boolean {
  return searchesToday >= cap;
}

/** Hash of an anonymous id, the UTC day, and a server salt. The hash does not include an IP or email. */
export function dailyVisitorHash(anonId: string, day: string, salt: string): string {
  return sha256Hex(`${salt}\n${day}\n${anonId}`);
}

export function utcDay(now: Date): string {
  return now.toISOString().slice(0, 10);
}

export function daysInRange(endDay: string, count: number): string[] {
  const [year, month, day] = endDay.split("-").map(Number);
  const end = Date.UTC(year, month - 1, day);
  const days: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    days.push(new Date(end - i * 86_400_000).toISOString().slice(0, 10));
  }
  return days;
}

export interface DayUsage {
  searches: number;
  braveRequests: number;
  visitors: string[];
  byVisitor: Record<string, number>;
}

export interface UsageSnapshot {
  salt: string;
  startingCreditUsd: number | null;
  costPerRequestUsd: number | null;
  lowCreditUsd: number | null;
  lowAlertSent: boolean;
  allTimeSearches: number;
  allTimeBraveRequests: number;
  days: Record<string, DayUsage>;
  /** Queries already sent upstream, keyed by cap-day then visitor hash. Repeats are not counted. */
  served?: Record<string, Record<string, string[]>>;
  /** Zone that named the day keys. Missing means America/Boise, from before the Pacific switch. */
  capTimeZone?: string;
}

export function emptyUsage(salt: string): UsageSnapshot {
  return {
    salt,
    startingCreditUsd: null,
    costPerRequestUsd: null,
    lowCreditUsd: null,
    lowAlertSent: false,
    allTimeSearches: 0,
    allTimeBraveRequests: 0,
    days: {},
    served: {},
  };
}

export function capTimeZone(): string {
  return process.env.PRIZE_SCOUT_CAP_TIMEZONE?.trim() || DEFAULT_CAP_TIMEZONE;
}

/** Calendar date in the cap zone. The default zone is America/Los_Angeles. */
export function capDay(now: Date, timeZone = capTimeZone()): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

/**
 * Day key for a usage file. A file with no zone is still on Boise.
 * While Boise and Pacific name different dates, the in-progress Boise key is kept
 * so that hour neither grants a second 10 nor drops searches already counted.
 * Once both zones name the same date, the file moves to Pacific and later resets follow Pacific midnight.
 */
export function activeCapDay(now: Date, recordedZone?: string | null): { day: string; zone: string; migrated: boolean } {
  const target = capTimeZone();
  const recorded = recordedZone?.trim() || LEGACY_CAP_TIMEZONE;
  if (recorded === target) return { day: capDay(now, target), zone: target, migrated: false };
  const oldDay = capDay(now, recorded);
  const newDay = capDay(now, target);
  if (oldDay === newDay) return { day: newDay, zone: target, migrated: true };
  return { day: oldDay, zone: recorded, migrated: false };
}

export function donationUrl(): string {
  return process.env.PRIZE_SCOUT_DONATION_URL?.trim() ?? "";
}

export function alreadyServed(snapshot: UsageSnapshot, day: string, visitorHash: string, query: string): boolean {
  const list = snapshot.served?.[day]?.[visitorHash] ?? [];
  return list.includes(query.trim().toLowerCase());
}

export function rememberServed(snapshot: UsageSnapshot, day: string, visitorHash: string, query: string): UsageSnapshot {
  const normalized = query.trim().toLowerCase();
  const dayMap = snapshot.served?.[day] ?? {};
  const list = dayMap[visitorHash] ?? [];
  if (list.includes(normalized)) return snapshot;
  return {
    ...snapshot,
    served: { ...snapshot.served, [day]: { ...dayMap, [visitorHash]: [...list, normalized] } },
  };
}

function dayOf(snapshot: UsageSnapshot, day: string): DayUsage {
  return snapshot.days[day] ?? { searches: 0, braveRequests: 0, visitors: [], byVisitor: {} };
}

export function visitorSearchesOn(snapshot: UsageSnapshot, day: string, visitorHash: string): number {
  return dayOf(snapshot, day).byVisitor[visitorHash] ?? 0;
}

export interface SearchGate {
  paused: boolean;
  reason: "ok" | "no_key" | "credit" | "cap" | "global" | "cached";
}

export function searchGate(input: {
  hasKey: boolean;
  startingCreditUsd: number | null;
  braveRequests: number;
  costPerRequestUsd: number;
  searchesByVisitor: number;
  cap: number;
  globalToday?: number;
  globalCap?: number | null;
  cached?: boolean;
}): SearchGate {
  if (input.cached) return { paused: false, reason: "cached" };
  if (input.globalCap !== null && input.globalCap !== undefined && dailyCapReached(input.globalToday ?? 0, input.globalCap)) {
    return { paused: true, reason: "global" };
  }
  if (dailyCapReached(input.searchesByVisitor, input.cap)) return { paused: true, reason: "cap" };
  if (!input.hasKey) return { paused: true, reason: "no_key" };
  if (input.startingCreditUsd !== null && creditExhausted(remainingCreditUsd(input.startingCreditUsd, input.braveRequests, input.costPerRequestUsd))) {
    return { paused: true, reason: "credit" };
  }
  return { paused: false, reason: "ok" };
}

/** Records one allowed search. Caller must not call this when the gate is paused. */
export function recordAllowedSearch(snapshot: UsageSnapshot, day: string, visitorHash: string, braveCalled: boolean): UsageSnapshot {
  const current = dayOf(snapshot, day);
  const visitors = current.visitors.includes(visitorHash) ? current.visitors : [...current.visitors, visitorHash];
  const nextDay: DayUsage = {
    searches: current.searches + 1,
    braveRequests: current.braveRequests + (braveCalled ? 1 : 0),
    visitors,
    byVisitor: { ...current.byVisitor, [visitorHash]: (current.byVisitor[visitorHash] ?? 0) + 1 },
  };
  return {
    ...snapshot,
    allTimeSearches: snapshot.allTimeSearches + 1,
    allTimeBraveRequests: snapshot.allTimeBraveRequests + (braveCalled ? 1 : 0),
    days: { ...snapshot.days, [day]: nextDay },
  };
}

export function sumSearches(snapshot: UsageSnapshot, days: readonly string[]): number {
  return days.reduce((total, day) => total + (snapshot.days[day]?.searches ?? 0), 0);
}

export function resolvedCost(snapshot: UsageSnapshot): number {
  return snapshot.costPerRequestUsd !== null && snapshot.costPerRequestUsd > 0 ? snapshot.costPerRequestUsd : DEFAULT_COST_USD;
}

export function resolvedLow(snapshot: UsageSnapshot): number {
  return snapshot.lowCreditUsd !== null && snapshot.lowCreditUsd >= 0 ? snapshot.lowCreditUsd : DEFAULT_LOW_CREDIT_USD;
}
