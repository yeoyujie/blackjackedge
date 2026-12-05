import { describe, expect, it } from "vitest";
import { bestPlay, type Situation } from "./advisor";
import { DEFAULT_RULES, type Rules } from "@/engine/rules";
import type { Rank } from "@/engine/cards";

const shoe6H17: Rules = { ...DEFAULT_RULES }; // 6D H17 DAS LS
const shoe6S17: Rules = { ...DEFAULT_RULES, dealerHitsSoft17: false };

function play(cards: Rank[], up: Rank, rules: Rules = shoe6H17, over: Partial<Situation> = {}) {
  return bestPlay({ cards, dealerUp: up, rules, canDouble: cards.length === 2, canSplit: cards.length === 2, canSurrender: cards.length === 2 && rules.surrender !== "none", ...over }).action;
}

// Source of truth: Wizard of Odds 4–8 deck basic strategy charts (H17 and S17, DAS, late surrender).
describe("hard totals (6 decks)", () => {
  it.each([
    [["10", "6"], "9", "surrender"],
    [["10", "6"], "7", "hit"],
    [["10", "6"], "6", "stand"],
    [["10", "2"], "3", "hit"],
    [["10", "2"], "4", "stand"],
    [["9", "4"], "2", "stand"],
    [["7", "4"], "A", "double"], // H17
    [["6", "4"], "10", "hit"],
    [["5", "4"], "3", "double"],
    [["5", "4"], "2", "hit"],
    [["5", "3"], "6", "hit"],
    [["10", "5"], "10", "surrender"],
    [["10", "5"], "A", "surrender"], // H17 only
    [["10", "7"], "A", "surrender"], // H17 only
  ] as [Rank[], Rank, string][])("%j vs %s → %s", (cards, up, want) => {
    expect(play(cards, up)).toBe(want);
  });

  it("does not double 11 vs A or surrender 15 vs A when the dealer stands on soft 17", () => {
    expect(play(["7", "4"], "A", shoe6S17)).toBe("hit");
    expect(play(["10", "5"], "A", shoe6S17)).toBe("hit");
  });

  it("falls back to hitting 16 vs 10 when surrender is unavailable", () => {
    expect(play(["10", "6"], "10", shoe6H17, { canSurrender: false })).toBe("hit");
  });

  it("stands on a three-card 16 vs 6 and hits a three-card 16 vs 10", () => {
    expect(play(["5", "5", "6"], "6")).toBe("stand");
    expect(play(["5", "5", "6"], "10", shoe6H17, { canSurrender: false })).toBe("hit");
  });
});

describe("soft totals (6 decks)", () => {
  it.each([
    [["A", "7"], "2", "double"], // H17: Ds vs 2
    [["A", "7"], "7", "stand"],
    [["A", "7"], "9", "hit"],
    [["A", "8"], "6", "double"], // H17
    [["A", "6"], "3", "double"],
    [["A", "6"], "2", "hit"],
    [["A", "2"], "4", "hit"],
    [["A", "2"], "5", "double"],
    [["A", "4"], "4", "double"],
  ] as [Rank[], Rank, string][])("%j vs %s → %s", (cards, up, want) => {
    expect(play(cards, up)).toBe(want);
  });

  it("stands soft 18 vs 2 and soft 19 vs 6 when the dealer stands on soft 17", () => {
    expect(play(["A", "7"], "2", shoe6S17)).toBe("stand");
    expect(play(["A", "8"], "6", shoe6S17)).toBe("stand");
  });

  it("stands soft 18 vs 3 when doubling is not allowed (Ds → stand)", () => {
    expect(play(["A", "7"], "3", shoe6H17, { canDouble: false })).toBe("stand");
  });
});

describe("pairs (6 decks)", () => {
  it.each([
    [["8", "8"], "10", "split"],
    [["A", "A"], "A", "split"],
    [["10", "10"], "6", "stand"],
    [["9", "9"], "7", "stand"],
    [["9", "9"], "8", "split"],
    [["5", "5"], "9", "double"],
    [["4", "4"], "5", "split"], // DAS
    [["2", "2"], "2", "split"], // DAS
    [["6", "6"], "2", "split"], // DAS
    [["7", "7"], "8", "hit"],
  ] as [Rank[], Rank, string][])("%j vs %s → %s", (cards, up, want) => {
    expect(play(cards, up)).toBe(want);
  });

  it("does not split 4,4 vs 5 or 2,2 vs 2 without double-after-split", () => {
    const ndas = { ...shoe6H17, doubleAfterSplit: false };
    expect(play(["4", "4"], "5", ndas)).toBe("hit");
    expect(play(["2", "2"], "2", ndas)).toBe("hit");
  });
});

describe("single deck adjustments", () => {
  const sd: Rules = { ...DEFAULT_RULES, decks: 1, dealerHitsSoft17: false, surrender: "none" };
  it("doubles 11 vs A, 9 vs 2 and 8 vs 6 off the top of a single deck", () => {
    expect(play(["7", "4"], "A", sd)).toBe("double");
    expect(play(["5", "4"], "2", sd)).toBe("double");
    expect(play(["5", "3"], "6", sd)).toBe("double");
  });
});

describe("explanations", () => {
  it("explains a stiff hand vs a strong upcard in plain English", () => {
    const r = bestPlay({ cards: ["10", "6"], dealerUp: "10", rules: shoe6H17, canDouble: true, canSplit: false, canSurrender: false });
    expect(r.spot).toBe("hard-stiff");
    expect(r.why.length).toBeGreaterThan(20);
  });
});
