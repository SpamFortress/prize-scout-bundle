import { describe, expect, it } from "vitest";
import { allowanceText } from "@/domain/usage";

describe("searches left label", () => {
  it("shows one total, explains free and bonus in the tip, and says out only when nothing remains", () => {
    expect(allowanceText(8, 0, 0)).toEqual({ text: "8 searches left", tip: "8 free today", out: false });
    expect(allowanceText(1, 0, 0)).toEqual({ text: "1 search left", tip: "1 free today", out: false });
    expect(allowanceText(8, 40, 2)).toEqual({ text: "48 searches left", tip: "8 free today · 40 bonus", out: false });
    expect(allowanceText(0, 40, 0)).toEqual({ text: "40 searches left", tip: "0 free today · 40 bonus", out: false });
    expect(allowanceText(0, 1, 5)).toEqual({ text: "1 search left", tip: "0 free today · 1 bonus", out: false });
    expect(allowanceText(0, 0, 3)).toEqual({ text: "0 searches left", tip: "0 free today", out: false });
    expect(allowanceText(0, 0, 0)).toEqual({ text: "Out of searches", tip: "", out: true });
  });
});
