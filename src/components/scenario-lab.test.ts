import { describe, expect, it } from "vitest";
import { totalOfRanks } from "@/engine/hand";
import { exampleCards } from "./scenario-lab";

describe("exampleCards", () => {
  it("gives every hard total in the picker as a two-card starting hand", () => {
    for (let v = 5; v <= 20; v++) {
      const cards = exampleCards("hard", v);
      expect(cards, `hard ${v}`).toHaveLength(2);
      expect(totalOfRanks(cards), `hard ${v}`).toEqual({ total: v, soft: false });
    }
  });
});
