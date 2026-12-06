import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, initTable, tableReducer, type TableState } from "./table-store";
import { EMPTY_SESSION } from "./types";

/** A hand of 10,7 against a dealer ace, waiting on the insurance decision. */
function insuranceSpot(bankroll = 1000): TableState {
  let s = tableReducer(initTable(1), { type: "hydrate", settings: DEFAULT_SETTINGS, session: EMPTY_SESSION, bankroll, seed: 1 });
  s = tableReducer(s, { type: "dealRig", rig: { player: ["10", "7"], dealerUp: "A", dealerHole: "9" } });
  expect(s.game.phase).toBe("insurance");
  return s;
}

describe("insurance decisions", () => {
  it("records declining insurance as a correct decision", () => {
    const s = tableReducer(insuranceSpot(), { type: "insurance", take: false });
    expect(s.session.decisions).toHaveLength(1);
    expect(s.roundDecisions).toEqual(s.session.decisions);
    expect(s.session.decisions[0]).toMatchObject({
      label: "Insurance",
      cards: ["10", "7"],
      up: "A",
      chosen: "no-insurance",
      recommended: "no-insurance",
      correct: true,
      evLoss: 0,
    });
  });

  it("records taking insurance as a miss that costs EV", () => {
    const s = tableReducer(insuranceSpot(), { type: "insurance", take: true });
    expect(s.session.decisions).toHaveLength(1);
    expect(s.session.decisions[0]).toMatchObject({ chosen: "insurance", recommended: "no-insurance", correct: false });
    expect(s.session.decisions[0].evLoss).toBeGreaterThan(0);
    expect(s.feedback).toMatchObject({ correct: false, chosen: "insurance", recommended: "no-insurance" });
  });

  it("ignores taking insurance the bankroll cannot cover, with no feedback or record", () => {
    const before = insuranceSpot(10);
    const s = tableReducer(before, { type: "insurance", take: true });
    expect(s.feedback).toBeNull();
    expect(s.session.decisions).toHaveLength(0);
    expect(s.game.phase).toBe("insurance");
    expect(tableReducer(s, { type: "insurance", take: false }).session.decisions).toHaveLength(1);
  });
});
