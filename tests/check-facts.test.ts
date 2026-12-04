import { describe, expect, it } from "vitest";
import { bucketRows, checkFactLabels } from "@/config/results-view";
import { comparePracticeOrder } from "@/app/design-preview/entries-sample";

describe("check facts", () => {
  it("names only the unconfirmed facts already stored on the row", () => {
    expect(checkFactLabels(undefined)).toEqual([]);
    expect(checkFactLabels([])).toEqual([]);
    expect(checkFactLabels(["eligibility", "not-a-fact", "endDate"])).toEqual(["End date not stated", "Eligibility not stated"]);
    expect(checkFactLabels(["entryMethod", "freeEntry"])).toEqual(["Free entry not stated", "Entry method not stated"]);
  });

  it("keeps verified rows ahead of needs-checking rows after each group is sorted", () => {
    const rows = [
      { id: "check-late", listingGroup: "check", placement: "main" as const, end: "2027-12-01", published: "2026-02-01" },
      { id: "verified-old", listingGroup: "verified", placement: "main" as const, end: "2027-03-01", published: "2026-01-01" },
      { id: "verified-new", listingGroup: "verified", placement: "main" as const, end: "2027-01-01", published: "2026-06-01" },
      { id: "paid", listingGroup: "store", placement: "main" as const, end: "2027-01-01", published: "2026-01-01" },
      { id: "check-early", listingGroup: "check", placement: "main" as const, end: "2027-02-01", published: "2026-01-01" },
    ];
    const buckets = bucketRows(rows);
    const sort = <T extends { end: string; published?: string }>(list: T[]) => [...list].sort((a, b) => comparePracticeOrder(a, b, "newest"));
    const primary = [...sort(buckets.main), ...sort(buckets.needsChecking)].map((row) => row.id);
    expect(primary).toEqual(["verified-new", "verified-old", "check-late", "check-early"]);
    expect(buckets.paid.map((row) => row.id)).toEqual(["paid"]);
    expect([...sort(buckets.main), ...sort(buckets.needsChecking)].filter((row) => row.listingGroup === "verified").map((row) => row.id)).toEqual(["verified-new", "verified-old"]);
  });
});
