import { describe, expect, it } from "vitest";
import { DEFAULT_RULES } from "@/engine/rules";
import { simulateSpot } from "./simulate";

const EMPTY = { n: 0, win: 0, push: 0, lose: 0, ev: 0 };

describe("simulateSpot", () => {
  it("plays a legal spot out and reports rates that sum to one", () => {
    const r = simulateSpot(["10", "6"], "6", DEFAULT_RULES, "stand", 200);
    expect(r.n).toBe(200);
    expect(r.win + r.push + r.lose).toBeCloseTo(1, 12);
    expect(Number.isFinite(r.ev)).toBe(true);
  });

  it("returns an empty result, not NaN, when the forced action is illegal", () => {
    expect(simulateSpot(["5", "4"], "6", { ...DEFAULT_RULES, doubleOn: "10-11" }, "double", 100)).toEqual({ action: "double", ...EMPTY });
  });

  it("returns an empty result, not NaN, when every round settles on the deal", () => {
    expect(simulateSpot(["A", "K"], "6", DEFAULT_RULES, "stand", 20)).toEqual({ action: "stand", ...EMPTY });
  });
});
