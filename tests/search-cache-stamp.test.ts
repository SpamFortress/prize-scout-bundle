import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LIST_VERSION } from "@/domain/result-placement";
import { readSearchCache, writeSearchCache } from "@/server/search-cache";

const dirs: string[] = [];

afterEach(() => {
  delete process.env.PRIZE_SCOUT_DATA_DIR;
  delete process.env.PRIZE_SCOUT_BUILD_SHA;
  delete process.env.PRIZE_SCOUT_STORE;
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("same-day search cache stamp", () => {
  it("drops a cached query when the build sha or the list version changes", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "cache-stamp-"));
    dirs.push(dir);
    process.env.PRIZE_SCOUT_DATA_DIR = dir;
    const listings = [{ url: "https://example.com/before", title: "Before" }];
    await writeSearchCache("browser", "2026-12-07", "hawaii", { listings, nextOffset: 4 });
    expect(await readSearchCache("browser", "2026-12-07", "hawaii")).toEqual({ listings, nextOffset: 4 });
    const file = path.join(dir, "browser-cache.json");
    const saved = JSON.parse(readFileSync(file, "utf8")) as { build: string; listVersion: string; day: string };
    expect(saved.day).toBe("2026-12-07");
    expect(saved.build).toBe("local");
    expect(saved.listVersion).toBe(LIST_VERSION);

    process.env.PRIZE_SCOUT_BUILD_SHA = "build-after";
    expect(await readSearchCache("browser", "2026-12-07", "hawaii")).toBeNull();
    delete process.env.PRIZE_SCOUT_BUILD_SHA;
    expect(await readSearchCache("browser", "2026-12-07", "hawaii")).toEqual({ listings, nextOffset: 4 });

    const stale = JSON.parse(readFileSync(file, "utf8")) as { listVersion: string };
    stale.listVersion = "2026-12-06.1";
    writeFileSync(file, JSON.stringify(stale));
    expect(await readSearchCache("browser", "2026-12-07", "hawaii")).toBeNull();
  });
});
