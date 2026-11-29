import { describe, expect, it } from "vitest";
import {
  SEARCHING_LABEL,
  SEARCH_FAILED,
  appendPracticeSearch,
  clearPracticeSearch,
  removePracticeSearch,
  replacePracticeSearch,
  rowsForQueryBundles,
} from "@/app/design-preview/entries-sample";

describe("search chips", () => {
  it("replaces on Search, appends on Add search, and keeps an overlapping row until both chips are gone", () => {
    const first = replacePracticeSearch("chair", "a");
    expect(first?.map((group) => group.query)).toEqual(["chair"]);
    const added = appendPracticeSearch(first ?? [], "table", "b");
    expect(added?.map((group) => group.query)).toEqual(["chair", "table"]);
    expect(replacePracticeSearch("lamp", "c")?.map((group) => group.query)).toEqual(["lamp"]);
    expect(clearPracticeSearch()).toEqual([]);
    expect(appendPracticeSearch([], "   ", "d")).toBeNull();

    const bundles = [
      { id: "a", query: "chair", rows: [{ id: "shared" }, { id: "only-chair" }] },
      { id: "b", query: "table", rows: [{ id: "shared" }, { id: "only-table" }] },
    ];
    expect(rowsForQueryBundles(bundles).map((row) => row.id)).toEqual(["shared", "only-chair", "only-table"]);
    const kept = removePracticeSearch(
      [
        { id: "a", query: "chair", active: true },
        { id: "b", query: "table", active: false },
      ],
      "a",
    );
    const remaining = bundles.filter((bundle) => kept.some((group) => group.id === bundle.id));
    expect(rowsForQueryBundles(remaining).map((row) => row.id)).toEqual(["shared", "only-table"]);
    expect(rowsForQueryBundles([])).toEqual([]);
  });

  it("names the loading label and the failure line", () => {
    expect(SEARCHING_LABEL).toBe("Searching…");
    expect(SEARCH_FAILED).toContain("did not finish");
  });
});
