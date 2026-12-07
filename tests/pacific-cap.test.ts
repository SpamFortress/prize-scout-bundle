import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CAP_LINE, CAP_RESET, DEFAULT_CAP_TIMEZONE, activeCapDay, capDay, dailyVisitorHash, emptyUsage, recordAllowedSearch, type UsageSnapshot } from "@/domain/usage";
import { beginSearch } from "@/server/usage-store";
import { readSearchCache, writeSearchCache } from "@/server/search-cache";

const dirs: string[] = [];

afterEach(() => {
  delete process.env.PRIZE_SCOUT_USAGE_FILE;
  delete process.env.PRIZE_SCOUT_DATA_DIR;
  delete process.env.PRIZE_SCOUT_FREE_DAILY_CAP;
  delete process.env.PRIZE_SCOUT_CAP_TIMEZONE;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function useDir(): { dir: string; file: string } {
  const dir = mkdtempSync(path.join(tmpdir(), "pacific-cap-"));
  dirs.push(dir);
  const file = path.join(dir, "usage.json");
  process.env.PRIZE_SCOUT_USAGE_FILE = file;
  process.env.PRIZE_SCOUT_DATA_DIR = dir;
  process.env.PRIZE_SCOUT_FREE_DAILY_CAP = "10";
  return { dir, file };
}

function readSnapshot(file: string): UsageSnapshot {
  return JSON.parse(readFileSync(file, "utf8")) as UsageSnapshot;
}

describe("Pacific search cap", () => {
  it("resets at Pacific midnight and keeps a same-day cache on that day", async () => {
    const { file } = useDir();
    const anonId = "browser-pacific";
    const beforeMidnight = new Date("2026-11-11T07:59:00.000Z");
    const afterMidnight = new Date("2026-11-11T08:01:00.000Z");
    expect(capDay(beforeMidnight)).toBe("2026-11-10");
    expect(capDay(afterMidnight)).toBe("2026-11-11");
    expect(capDay(beforeMidnight, "America/Los_Angeles")).toBe("2026-11-10");
    expect(capDay(beforeMidnight, "America/Boise")).toBe("2026-11-11");
    expect(DEFAULT_CAP_TIMEZONE).toBe("America/Los_Angeles");
    expect(CAP_RESET).toBe("Resets at midnight Pacific.");
    expect(CAP_LINE).toContain("midnight Pacific");
    expect(CAP_LINE).not.toContain("Boise");

    for (let index = 0; index < 9; index += 1) {
      const result = await beginSearch({ anonId, hasKey: true, now: beforeMidnight, query: `before-${index}` });
      expect(result.paused).toBe(false);
      expect(result.day).toBe("2026-11-10");
    }
    const tenth = await beginSearch({ anonId, hasKey: true, now: beforeMidnight, query: "lamp" });
    expect(tenth.paused).toBe(false);
    expect(tenth.day).toBe("2026-11-10");
    const listings = [{ url: "https://example.com/lamp", title: "Lamp" }];
    await writeSearchCache(anonId, tenth.day, "lamp", { listings, nextOffset: 5 });
    const repeat = await beginSearch({ anonId, hasKey: true, now: beforeMidnight, query: "lamp" });
    expect(repeat.cached).toBe(true);
    expect(repeat.day).toBe("2026-11-10");
    expect(repeat.summary.searchesToday).toBe(10);
    const capped = await beginSearch({ anonId, hasKey: true, now: beforeMidnight, query: "one-more" });
    expect(capped.paused).toBe(true);
    expect(capped.reason).toBe("cap");

    const fresh = await beginSearch({ anonId, hasKey: true, now: afterMidnight, query: "lamp" });
    expect(fresh.paused).toBe(false);
    expect(fresh.cached).toBeFalsy();
    expect(fresh.day).toBe("2026-11-11");
    expect(fresh.summary.searchesToday).toBe(1);
    expect(await readSearchCache(anonId, fresh.day, "lamp")).toBeNull();
    expect(await readSearchCache(anonId, "2026-11-10", "lamp")).toEqual({ listings, nextOffset: 5 });
    const stored = readSnapshot(file);
    expect(stored.capTimeZone).toBe("America/Los_Angeles");
    expect(stored.days["2026-11-10"]?.searches).toBe(10);
    expect(stored.days["2026-11-11"]?.searches).toBe(1);
  });

  it("keeps an in-progress Boise count across the switch and then follows Pacific midnight", async () => {
    const { file } = useDir();
    const anonId = "browser-legacy";
    const salt = "seed-salt";
    const boiseDay = "2026-11-10";
    const mismatch = new Date("2026-11-10T07:30:00.000Z");
    const aligned = new Date("2026-11-10T08:30:00.000Z");
    expect(activeCapDay(mismatch, undefined)).toEqual({ day: boiseDay, zone: "America/Boise", migrated: false });
    expect(activeCapDay(aligned, undefined).migrated).toBe(true);
    expect(capDay(mismatch, "America/Los_Angeles")).toBe("2026-11-09");
    let snapshot = emptyUsage(salt);
    const hash = dailyVisitorHash(anonId, boiseDay, salt);
    for (let index = 0; index < 7; index += 1) snapshot = recordAllowedSearch(snapshot, boiseDay, hash, true);
    writeFileSync(file, JSON.stringify(snapshot));

    const during = await beginSearch({ anonId, hasKey: true, now: mismatch, query: "during" });
    expect(during.paused).toBe(false);
    expect(during.day).toBe(boiseDay);
    expect(during.visitorSearches).toBe(8);
    let stored = readSnapshot(file);
    expect(stored.capTimeZone).toBeUndefined();
    expect(stored.days["2026-11-09"]).toBeUndefined();
    expect(stored.days[boiseDay]?.searches).toBe(8);

    const moved = await beginSearch({ anonId, hasKey: true, now: aligned, query: "aligned" });
    expect(moved.day).toBe(boiseDay);
    expect(moved.visitorSearches).toBe(9);
    stored = readSnapshot(file);
    expect(stored.capTimeZone).toBe("America/Los_Angeles");
    expect(stored.days[boiseDay]?.searches).toBe(9);

    const still = new Date("2026-11-11T07:59:00.000Z");
    const tenth = await beginSearch({ anonId, hasKey: true, now: still, query: "still-pacific" });
    expect(tenth.day).toBe("2026-11-10");
    expect(tenth.visitorSearches).toBe(10);
    const paused = await beginSearch({ anonId, hasKey: true, now: still, query: "over" });
    expect(paused.paused).toBe(true);

    const nextDay = new Date("2026-11-11T08:01:00.000Z");
    const reset = await beginSearch({ anonId, hasKey: true, now: nextDay, query: "after-midnight" });
    expect(reset.paused).toBe(false);
    expect(reset.day).toBe("2026-11-11");
    expect(reset.visitorSearches).toBe(1);
    stored = readSnapshot(file);
    expect(stored.days["2026-11-10"]?.searches).toBe(10);
    expect(stored.days["2026-11-11"]?.searches).toBe(1);
    expect(stored.days["2026-11-09"]).toBeUndefined();
  });
});
