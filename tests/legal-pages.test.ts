import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { startEphemeralScout } from "./ephemeral-server";

const privacy = readFileSync(path.join(process.cwd(), "src/app/privacy/page.tsx"), "utf8");
const terms = readFileSync(path.join(process.cwd(), "src/app/terms/page.tsx"), "utf8");
const footer = readFileSync(path.join(process.cwd(), "src/components/site-footer.tsx"), "utf8");
const about = readFileSync(path.join(process.cwd(), "src/app/about/page.tsx"), "utf8");
const profile = readFileSync(path.join(process.cwd(), "src/app/profile/page.tsx"), "utf8");
const popup = readFileSync(path.join(process.cwd(), "extension/popup.html"), "utf8");
const manifest = readFileSync(path.join(process.cwd(), "extension/manifest.json"), "utf8");

describe("privacy and terms", () => {
  it("names Brave, Ko-fi, and the signed cookie, and keeps the contact placeholder", () => {
    expect(privacy).toContain("Brave");
    expect(privacy).toContain("Ko-fi");
    expect(privacy).toContain("HttpOnly");
    expect(privacy).toContain("ps_id");
    expect(privacy).toContain("PRIZE_SCOUT_CONTACT_EMAIL");
    expect(privacy).toContain("Delete my data");
    expect(privacy).toContain("Nov 28, 2026");
    expect(privacy).toContain("not written to D1");
    expect(privacy).not.toContain("Winters");
    expect(privacy).not.toContain("Bonners");
    expect(terms).toContain("Nov 28, 2026");
    expect(terms).toContain("the state where the operator resides");
    expect(terms).toContain("ten dollars");
    expect(terms).toContain("never submits");
    expect(terms).toContain("not legal advice");
    expect(terms).toContain("Fill the free entry form yourself");
    expect(terms).not.toContain("Winters");
    expect(terms).not.toContain("Idaho");
  });

  it("links privacy and terms from the footer, About, Profile, and the add-on", () => {
    expect(footer).toContain('href="/privacy"');
    expect(footer).toContain('href="/terms"');
    expect(footer).toContain('data-site-footer="yes"');
    expect(about).toContain('href="/privacy"');
    expect(about).toContain('href="/terms"');
    expect(profile).toContain('href="/privacy"');
    expect(profile).toContain('href="/terms"');
    expect(popup).toContain('id="privacy"');
    expect(popup).toContain("/privacy");
    expect(manifest).toContain("Privacy policy");
  });

  it("serves both pages", async () => {
    const scout = await startEphemeralScout();
    try {
      const privacyResponse = await fetch(`${scout.origin}/privacy`);
      const termsResponse = await fetch(`${scout.origin}/terms`);
      const privacyHtml = await privacyResponse.text();
      const termsHtml = await termsResponse.text();
      expect(privacyResponse.status).toBe(200);
      expect(termsResponse.status).toBe(200);
      expect(privacyHtml).toContain("Brave");
      expect(privacyHtml).toContain("Ko-fi");
      expect(privacyHtml).toContain("ps_id");
      expect(privacyHtml).toContain("TODO-contact@example.com");
      expect(privacyHtml).not.toContain("Winters");
      expect(privacyHtml).toContain('href="/privacy"');
      expect(privacyHtml).toContain('href="/terms"');
      expect(termsHtml).toContain("never submits");
      expect(termsHtml).toContain('href="/privacy"');
    } finally {
      await scout.stop();
    }
  }, 120_000);
});
