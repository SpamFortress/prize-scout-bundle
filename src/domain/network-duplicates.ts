export interface NetworkRow {
  url: string;
  title: string;
  prize?: string | null;
  endIso?: string | null;
  sponsor?: string | null;
}

export const NETWORK_DUPLICATE_HINT = "This looks like the same contest on another site. A network may allow one entry per person across its sites.";

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

const COMMON_PATH = new Set(["giveaways", "giveaway", "sweeps", "sweepstakes", "contest", "contests", "enter", "rules", "widget"]);

/** Campaign or widget ids on a hosted entry page. */
export function campaignIds(url: string): string[] {
  try {
    const parsed = new URL(url);
    const parts = parsed.pathname.split("/").filter((part) => part.length >= 4 && !COMMON_PATH.has(part.toLowerCase()) && /\d/.test(part));
    const widget = parsed.searchParams.get("widget") || parsed.searchParams.get("campaign");
    return widget && widget.length >= 4 ? [...parts, widget] : parts;
  } catch {
    return [];
  }
}

export function campaignId(url: string): string | null {
  return campaignIds(url)[0] ?? null;
}

function normalized(value: string | null | undefined): string {
  return (value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function sameContest(left: NetworkRow, right: NetworkRow): boolean {
  const rightIds = new Set(campaignIds(right.url));
  if (campaignIds(left.url).some((id) => rightIds.has(id))) return true;
  const prize = normalized(left.prize);
  const end = left.endIso ?? "";
  if (!prize || /not stated/.test(prize) || !end || end !== (right.endIso ?? "")) return false;
  const sponsor = normalized(left.sponsor) || normalized(left.title);
  const other = normalized(right.sponsor) || normalized(right.title);
  if (!sponsor || sponsor !== other) return false;
  return normalized(left.prize) === normalized(right.prize);
}

/** Hint for a row that shares a campaign id or the same sponsor, prize, and end date with another host. */
export function networkDuplicateHint(row: NetworkRow, rows: readonly NetworkRow[]): string | null {
  const host = hostOf(row.url);
  const sibling = rows.some((other) => other.url !== row.url && hostOf(other.url) !== host && sameContest(row, other));
  return sibling ? NETWORK_DUPLICATE_HINT : null;
}
