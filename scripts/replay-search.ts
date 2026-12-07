/**
 * Re-rank a saved search file offline. No page is fetched.
 *
 * Usage: npm run replay -- <saved-search.json>
 *
 * The file is the JSON a search run writes, with a listings, results, or hits array.
 * Each item needs a url and a title. Snippet text may be snippet or description.
 * Optional now is an ISO time. The default is the current clock.
 */
import { readFileSync } from "node:fs";
import { tallyRows, type PlacementRow } from "@/domain/result-placement";

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function rowFrom(value: unknown): PlacementRow | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const url = text(record.url);
  const title = text(record.title);
  if (!url.startsWith("https://") || !title) return null;
  const needs = Array.isArray(record.needsChecking) ? record.needsChecking.filter((item): item is string => typeof item === "string") : undefined;
  return {
    url,
    title,
    snippet: text(record.snippet) || text(record.description),
    prize: text(record.prize) || undefined,
    endIso: text(record.endIso) || text(record.end) || undefined,
    rulesNote: text(record.rulesNote) || undefined,
    listingGroup: text(record.listingGroup) || undefined,
    placement: record.placement === "related" || record.placement === "main" ? record.placement : undefined,
    freeMethodLabel: text(record.freeMethodLabel) || undefined,
    sponsorPageBlocked: record.sponsorPageBlocked === true,
    needsChecking: needs,
  };
}

function listingsFrom(parsed: unknown): { query: string; now: Date; rows: PlacementRow[] } {
  const record = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
  const source = Array.isArray(parsed) ? parsed : record?.listings ?? record?.results ?? record?.hits;
  if (!Array.isArray(source)) throw new Error("The file needs a listings, results, or hits array.");
  const rows = source.map(rowFrom).filter((row): row is PlacementRow => row !== null);
  const nowText = record ? text(record.now) : "";
  const now = nowText ? new Date(nowText) : new Date();
  if (Number.isNaN(now.getTime())) throw new Error("The now field is not a time.");
  return { query: record ? text(record.query) : "", now, rows };
}

function main() {
  const file = process.argv[2];
  if (!file) {
    console.error("Usage: npm run replay -- <saved-search.json>");
    process.exit(1);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    console.error("The search file could not be read as JSON.");
    process.exit(1);
  }
  let loaded: { query: string; now: Date; rows: PlacementRow[] };
  try {
    loaded = listingsFrom(parsed);
  } catch (error) {
    console.error(error instanceof Error ? error.message : "The search file could not be read.");
    process.exit(1);
  }
  const tally = tallyRows(loaded.rows, loaded.now);
  if (loaded.query) console.log(`query ${loaded.query}`);
  console.log(`main ${tally.main.length}`);
  console.log(`Related ${tally.related.length}`);
  console.log(`hidden ${tally.hidden.length}`);
  tally.main.slice(0, 5).forEach((row, index) => {
    console.log(`${index + 1}. ${row.title}`);
    console.log(`   ${row.url}`);
  });
}

main();
