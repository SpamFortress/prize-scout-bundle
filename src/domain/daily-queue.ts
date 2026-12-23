import { blocksPrefill } from "@/app/design-preview/entries-sample";
import { nextEligibleAt, type EntryClock, type RulesZone } from "./entry-clock";

export const OPEN_UNENTERED_CAP = 8;

export interface QueueRow {
  id: string;
  url: string;
  title: string;
  entryClock?: EntryClock | null;
  entryLimit?: string | null;
  rulesTimeZone?: RulesZone | null;
  methods?: Array<"free" | "paid">;
  purchaseEntry?: boolean;
  rulesNote?: string | null;
  freeMethodLabel?: string | null;
  listingGroup?: string | null;
  status?: string;
}

function recurring(row: QueueRow): boolean {
  if (row.entryClock === "calendar_day" || row.entryClock === "rolling_24h" || row.entryClock === "weekly") return true;
  return /\b(?:daily|weekly)\b/i.test(row.entryLimit ?? "");
}

function paidOrContribution(row: QueueRow): boolean {
  return blocksPrefill({
    title: row.title,
    status: row.status ?? "",
    rulesNote: row.rulesNote ?? undefined,
    freeMethodLabel: row.freeMethodLabel ?? undefined,
    methods: row.methods,
    purchaseEntry: row.purchaseEntry,
    listingGroup: row.listingGroup === "verified" || row.listingGroup === "store" || row.listingGroup === "directory" || row.listingGroup === "social" || row.listingGroup === "article" || row.listingGroup === "check" ? row.listingGroup : undefined,
  });
}

function enteredThisPeriod(row: QueueRow, enteredAt: string | undefined, now: Date): boolean {
  if (!enteredAt) return false;
  const entered = new Date(enteredAt);
  if (Number.isNaN(entered.getTime())) return false;
  const clock: EntryClock = row.entryClock ?? (/\bweekly\b/i.test(row.entryLimit ?? "") ? "weekly" : /\bdaily\b/i.test(row.entryLimit ?? "") ? "calendar_day" : "unstated");
  const zone = row.rulesTimeZone ?? { iana: null, assumed: true };
  const next = nextEligibleAt(clock, entered, zone);
  if (!next) return true;
  return next.at.getTime() > now.getTime();
}

/** Tracked recurring free contests whose current period is not marked entered. Paid and contribution paths stay out. */
export function dueUnentered(rows: readonly QueueRow[], enteredAt: Readonly<Record<string, string>>, now: Date): QueueRow[] {
  return rows.filter((row) => {
    if (!row.url.startsWith("https://")) return false;
    if (!recurring(row) || paidOrContribution(row)) return false;
    return !enteredThisPeriod(row, enteredAt[row.id], now);
  });
}

export function openQueue(rows: readonly QueueRow[], cap = OPEN_UNENTERED_CAP): QueueRow[] {
  return rows.slice(0, cap);
}

export function popupNotice(opened: number, blocked: number, queued: number, cap = OPEN_UNENTERED_CAP): string {
  if (blocked > 0) return `Opened ${opened} of ${queued}. The browser blocked ${blocked} tab${blocked === 1 ? "" : "s"}. Nothing was submitted.`;
  if (queued > cap) return `Opened ${opened}. ${queued - cap} more are due and were not opened. Nothing was submitted.`;
  return `Opened ${opened} sponsor page${opened === 1 ? "" : "s"}. Nothing was submitted. You press Submit.`;
}
