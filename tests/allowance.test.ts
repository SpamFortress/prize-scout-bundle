import { describe, expect, it } from "vitest";
import { allowanceText } from "@/domain/usage";

describe("searches left label", () => {
  it("shows free searches, adds bonus when present, and says out only when nothing remains", () => {
    expect(allowanceText(8, 0, 0)).toEqual({ text: "8 left", out: false });
    expect(allowanceText(8, 40, 2)).toEqual({ text: "8 + 40 bonus", out: false });
    expect(allowanceText(0, 40, 0)).toEqual({ text: "0 + 40 bonus", out: false });
    expect(allowanceText(0, 0, 3)).toEqual({ text: "0 left", out: false });
    expect(allowanceText(0, 0, 0)).toEqual({ text: "Out of searches", out: true });
  });
});
