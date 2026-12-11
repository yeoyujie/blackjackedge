import { describe, expect, it } from "vitest";
import { totalOfRanks } from "@/engine/hand";
import { exampleCards, labHref, spotFromQuery } from "./scenario-lab";

describe("exampleCards", () => {
  it("gives every hard total in the picker as a two-card starting hand", () => {
    for (let v = 5; v <= 20; v++) {
      const cards = exampleCards("hard", v);
      expect(cards, `hard ${v}`).toHaveLength(2);
      expect(totalOfRanks(cards), `hard ${v}`).toEqual({ total: v, soft: false });
    }
  });
});

describe("spotFromQuery", () => {
  const fallback = { cards: ["A", "7"], up: "9" };

  it("loads a shared hand", () => {
    expect(spotFromQuery("10,6", "10")).toEqual({ cards: ["10", "6"], up: "10" });
    expect(spotFromQuery("A,2,3", "A")).toEqual({ cards: ["A", "2", "3"], up: "A" });
  });

  it("falls back to the default hand for a bust hand", () => {
    expect(spotFromQuery("K,Q,5", "9")).toEqual(fallback);
  });

  it("falls back to the default hand for unreadable cards or upcards", () => {
    expect(spotFromQuery("A,7,Z", "9")).toEqual(fallback);
    expect(spotFromQuery("A", "9")).toEqual(fallback);
    expect(spotFromQuery("10,6", "Z")).toEqual(fallback);
    expect(spotFromQuery(null, null)).toEqual(fallback);
  });
});

describe("labHref", () => {
  it("writes a link that spotFromQuery reads back to the same spot", () => {
    for (const spot of [{ cards: ["A", "7"], up: "9" }, { cards: ["10", "6"], up: "A" }, { cards: ["2", "3", "4"], up: "10" }] as const) {
      const url = new URL(labHref(spot.cards, spot.up), "https://x.test");
      expect(url.pathname).toBe("/lab");
      expect(spotFromQuery(url.searchParams.get("cards"), url.searchParams.get("up"))).toEqual({ cards: [...spot.cards], up: spot.up });
    }
  });
});
