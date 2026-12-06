import { describe, expect, it } from "vitest";
import { dealerOutcomes, evForActions } from "./ev";
import { DEFAULT_RULES, type Rules } from "@/engine/rules";
import { mulberry32 } from "@/engine/shoe";
import type { Rank } from "@/engine/cards";

const S17: Rules = { ...DEFAULT_RULES, dealerHitsSoft17: false, surrender: "none" };

// Infinite-deck S17 dealer bust rates (published tables; 5 cross-checked by a 2M-trial simulation: 0.4164).
describe("dealer outcome distribution", () => {
  it.each([
    ["2", 0.3536],
    ["5", 0.4166],
    ["6", 0.4232],
  ] as [Rank, number][])("dealer %s busts ≈ %d", (up, p) => {
    expect(dealerOutcomes(up, S17).bust).toBeCloseTo(p, 2);
  });

  it("is a probability distribution", () => {
    const d = dealerOutcomes("10", S17);
    const sum = Object.values(d).reduce((a, b) => a + b, 0);
    expect(sum).toBeCloseTo(1, 9);
  });
});

/** Independent brute-force infinite-deck simulator (no shared code with ev.ts). */
function simulate(start: number[], up: number, action: "stand" | "hit-once-then-stand", n: number): number {
  const rng = mulberry32(99);
  const card = () => {
    const r = Math.floor(rng() * 13) + 1;
    return r >= 10 ? 10 : r; // 1 = ace
  };
  const score = (cs: number[]) => {
    let t = cs.reduce((a, b) => a + b, 0);
    const soft = cs.includes(1) && t + 10 <= 21;
    if (soft) t += 10;
    return { t, soft };
  };
  let total = 0;
  let trials = 0;
  while (trials < n) {
    const dealer = [up, card()];
    if (score(dealer).t === 21) continue; // condition on dealer peek = no blackjack
    trials++;
    const p = [...start];
    if (action === "hit-once-then-stand") p.push(card());
    const pt = score(p).t;
    if (pt > 21) { total -= 1; continue; }
    while (score(dealer).t < 17) dealer.push(card()); // S17
    const dt = score(dealer).t;
    total += dt > 21 || pt > dt ? 1 : pt === dt ? 0 : -1;
  }
  return total / n;
}

describe("action EVs agree with an independent simulation", () => {
  it("16 vs 10: stand", () => {
    const ev = evForActions({ cards: ["10", "6"], dealerUp: "10", rules: S17, canDouble: true, canSplit: false, canSurrender: false });
    expect(ev.stand!).toBeCloseTo(simulate([10, 6], 10, "stand", 200_000), 1);
    expect(ev.stand!).toBeGreaterThan(-0.56);
    expect(ev.stand!).toBeLessThan(-0.52);
  });

  it("double 11 vs 6 equals twice the 'one card then stand' EV", () => {
    const ev = evForActions({ cards: ["6", "5"], dealerUp: "6", rules: S17, canDouble: true, canSplit: false, canSurrender: false });
    const sim = simulate([6, 5], 6, "hit-once-then-stand", 200_000);
    expect(ev.double!).toBeCloseTo(2 * sim, 1);
  });
});

describe("EV ranking matches the chart on clear-cut spots", () => {
  const best = (cards: Rank[], up: Rank) => {
    const ev = evForActions({ cards, dealerUp: up, rules: S17, canDouble: true, canSplit: true, canSurrender: false });
    return Object.entries(ev).sort((a, b) => b[1] - a[1])[0][0];
  };
  it.each([
    [["6", "5"], "6", "double"],
    [["10", "6"], "6", "stand"],
    [["10", "6"], "7", "hit"],
    [["A", "7"], "9", "hit"],
    [["8", "8"], "10", "split"],
    [["A", "A"], "6", "split"],
    [["10", "10"], "6", "stand"],
  ] as [Rank[], Rank, string][])("%j vs %s → %s", (cards, up, want) => {
    expect(best(cards, up)).toBe(want);
  });

  it("surrender is worth exactly −0.5 when the dealer peeks", () => {
    const ev = evForActions({ cards: ["10", "6"], dealerUp: "10", rules: DEFAULT_RULES, canDouble: true, canSplit: false, canSurrender: true });
    expect(ev.surrender).toBe(-0.5);
  });

  it("without a peek, late surrender also loses the whole bet whenever the dealer has blackjack", () => {
    const enhc: Rules = { ...DEFAULT_RULES, dealerPeeks: false, surrender: "late" };
    const surrender = (up: Rank) => evForActions({ cards: ["10", "6"], dealerUp: up, rules: enhc, canDouble: true, canSplit: false, canSurrender: true }).surrender;
    // Infinite deck: an ace hides under a 10 one time in 13, a ten under an ace four times in 13.
    expect(surrender("10")).toBeCloseTo(-0.5 * (12 / 13) - 1 / 13, 12);
    expect(surrender("A")).toBeCloseTo(-0.5 * (9 / 13) - 4 / 13, 12);
    expect(surrender("9")).toBe(-0.5);
  });
});
