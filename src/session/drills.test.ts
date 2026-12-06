import { describe, expect, it } from "vitest";
import { cardValue } from "@/engine/cards";
import { totalOfRanks } from "@/engine/hand";
import { DEFAULT_RULES } from "@/engine/rules";
import { bestPlay } from "@/strategy/advisor";
import { cardsFor } from "./drills";

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const deals = (kind: Parameters<typeof cardsFor>[0], value: number) => Array.from({ length: 50 }, () => cardsFor(kind, value));

describe("cardsFor", () => {
  it.each(range(5, 20))("deals a hard %i", (value) => {
    for (const cards of deals("hard", value)) expect(totalOfRanks(cards)).toEqual({ total: value, soft: false });
  });

  it.each(range(13, 21))("deals a soft %i", (value) => {
    for (const cards of deals("soft", value)) expect(totalOfRanks(cards)).toEqual({ total: value, soft: true });
  });

  it.each(range(2, 11))("deals a pair of %i", (value) => {
    for (const [a, b] of deals("pair", value)) {
      expect(cardValue(a)).toBe(value);
      expect(cardValue(b)).toBe(value);
    }
  });

  it("deals hard 20 as two different ten-value ranks that basic strategy stands on", () => {
    for (const [a, b] of deals("hard", 20)) {
      expect(a).not.toBe(b);
      const advice = bestPlay({ cards: [a, b], dealerUp: "6", rules: DEFAULT_RULES, canDouble: true, canSplit: true, canSurrender: true });
      expect(advice.action).toBe("stand");
    }
  });
});
