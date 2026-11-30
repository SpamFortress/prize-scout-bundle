import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { chromium } from "playwright";
import { startEphemeralScout } from "./ephemeral-server";

describe("save a search result", () => {
  it("shows a saved search result on the Saved tab and removes it when unchecked", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "scout-save-"));
    const scout = await startEphemeralScout({
      PRIZE_SCOUT_SEARCH_DRY_RUN: "1",
      PRIZE_SCOUT_DATA_DIR: dir,
      PRIZE_SCOUT_USAGE_FILE: path.join(dir, "usage.json"),
    });
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
      await page.goto(`${scout.origin}/practice`, { waitUntil: "networkidle" });
      await page.getByLabel("I want to win…").fill("oak table");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page.locator("[data-live-results=list]").waitFor();
      await page.getByText("1 result").waitFor();
      const row = page.locator("[data-entry-id]").first();
      await row.getByRole("checkbox", { name: /Save contest/ }).click();
      await page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Saved", exact: true }).click();
      await page.getByRole("heading", { name: "Saved", exact: true }).waitFor();
      await page.getByRole("button", { name: "oak table", exact: true }).waitFor();
      expect(await page.locator("[data-empty-tab]").count()).toBe(0);
      await page.getByRole("checkbox", { name: /Save contest/ }).click();
      await page.locator("[data-empty-tab]").waitFor();
    } finally {
      await browser.close();
      await scout.stop();
      await rm(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
