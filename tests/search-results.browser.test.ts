import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { chromium } from "playwright";
import { startEphemeralScout } from "./ephemeral-server";

describe("practice search results", () => {
  it("shows a loading line, chips, and Clear without touching Entries", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "scout-chips-"));
    const scout = await startEphemeralScout({
      PRIZE_SCOUT_SEARCH_DRY_RUN: "1",
      PRIZE_SCOUT_DATA_DIR: dir,
      PRIZE_SCOUT_USAGE_FILE: path.join(dir, "usage.json"),
    });
    const browser = await chromium.launch({ channel: "chrome", headless: true });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: "light" });
      await page.route("**/api/search", async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 400));
        await route.continue();
      });
      await page.goto(`${scout.origin}/practice/entries`, { waitUntil: "networkidle" });
      await page.locator("[data-entry-id=chair]").waitFor();
      await page.goto(`${scout.origin}/practice`, { waitUntil: "networkidle" });
      await page.getByLabel("I want to win…").fill("oak table");
      await page.getByRole("button", { name: "Search", exact: true }).click();
      await page.getByText("Searching…").waitFor();
      expect(await page.getByRole("button", { name: "Search", exact: true }).isDisabled()).toBe(true);
      await page.locator("[data-search-chips]").getByText("oak table").waitFor();
      await page.locator("[data-result-section='Needs checking']").waitFor();
      await page.getByText("Needs checking", { exact: true }).waitFor();
      await page.locator("[data-entry-id]").first().waitFor();
      await page.getByLabel("I want to win…").fill("desk lamp");
      await page.getByRole("button", { name: "Add search", exact: true }).click();
      await page.locator("[data-search-chips]").getByText("desk lamp").waitFor();
      expect(await page.locator("[data-search-chips]").getByText("oak table").count()).toBe(1);
      await page.getByRole("button", { name: "Remove oak table" }).click();
      expect(await page.locator("[data-search-chips]").getByText("oak table").count()).toBe(0);
      await page.locator("[data-search-chips]").getByText("desk lamp").waitFor();
      await page.getByRole("button", { name: "Clear", exact: true }).click();
      await page.locator("[data-practice-home=initial]").waitFor();
      await page.goto(`${scout.origin}/practice/entries`, { waitUntil: "networkidle" });
      await page.locator("[data-entry-id=chair]").waitFor();
    } finally {
      await browser.close();
      await scout.stop();
      await rm(dir, { recursive: true, force: true });
    }
  }, 120_000);
});
