import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@/engine/rules";
import { deviationFor } from "./deviations";

describe("deviationFor on pairs", () => {
  it("gives no hard-total index for a pair that basic strategy splits", () => {
    expect(deviationFor(["8", "8"], "10", 1, false)).toBeNull();
    expect(deviationFor(["8", "8"], "9", 6, false)).toBeNull();
    expect(deviationFor(["6", "6"], "2", 4, false)).toBeNull();
    expect(deviationFor(["6", "6"], "4", -1, false)).toBeNull();
  });

  it("applies the hard-total index to a pair played as its total", () => {
    expect(deviationFor(["5", "5"], "10", 4, false)).toMatchObject({ action: "double", active: true });
    expect(deviationFor(["6", "6"], "2", 4, false, { ...DEFAULT_RULES, doubleAfterSplit: false })).toMatchObject({ action: "stand", active: true });
  });

  it("still applies pair indices and the plain hard-total index", () => {
    expect(deviationFor(["10", "10"], "6", 4, false)).toMatchObject({ action: "split", active: true });
    expect(deviationFor(["10", "6"], "10", 1, false)).toMatchObject({ action: "stand", active: true });
  });
});

describe("deviationFor when surrender is available", () => {
  it("drops the no-surrender stand indices where basic strategy surrenders", () => {
    expect(deviationFor(["10", "6"], "10", 1, true)).toBeNull();
    expect(deviationFor(["10", "6"], "9", 6, true)).toBeNull();
    expect(deviationFor(["10", "5"], "10", 5, true)?.action).not.toBe("stand");
  });

  it("plays the Fab 4 index on 15 vs 10: surrender from TC 0 up, hit below", () => {
    expect(deviationFor(["10", "5"], "10", 1, true)).toMatchObject({ active: false, text: expect.stringContaining("stick with basic strategy") });
    expect(deviationFor(["10", "5"], "10", -1, true)).toMatchObject({ action: "hit", active: true });
  });

  it("keeps the stand indices where surrender is unavailable or basic strategy does not surrender", () => {
    expect(deviationFor(["10", "5"], "10", 5, false)).toMatchObject({ action: "stand", active: true });
    const singleDeckS17 = { ...DEFAULT_RULES, decks: 1 as const, dealerHitsSoft17: false };
    expect(deviationFor(["10", "6"], "9", 6, true, singleDeckS17)).toMatchObject({ action: "stand", active: true });
  });
});
