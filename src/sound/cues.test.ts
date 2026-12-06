import { describe, expect, it } from "vitest";
import { createGame, gameReducer, type GameState, type Rig } from "@/engine/game";
import { DEFAULT_RULES } from "@/engine/rules";
import { soundCues } from "./cues";

const NORMAL = 260;

function table(rig?: Rig, bet = 10) {
  const fresh = createGame({ rules: DEFAULT_RULES, bankroll: 1000, seed: 7 });
  const game = rig ? gameReducer(fresh, { type: "deal", bet, rig }) : fresh;
  return { game, bet };
}

const after = (s: { game: GameState; bet: number }, action: Parameters<typeof gameReducer>[1]) => ({ ...s, game: gameReducer(s.game, action) });

describe("soundCues", () => {
  it("clacks the bet, then deals four cards in dealing order", () => {
    const before = table();
    const dealt = after(before, { type: "deal", bet: 10, rig: { player: ["10", "6"], dealerUp: "9", dealerHole: "7" } });
    expect(soundCues(before, dealt, NORMAL)).toEqual([
      { sound: "chips", at: 0 },
      { sound: "card", at: 0 },
      { sound: "card", at: 182 },
      { sound: "card", at: 364 },
      { sound: "card", at: 546 },
    ]);
  });

  it("plays one card sound at instant speed instead of four on top of each other", () => {
    const before = table();
    const dealt = after(before, { type: "deal", bet: 10, rig: { player: ["10", "6"], dealerUp: "9", dealerHole: "7" } });
    expect(soundCues(before, dealt, 0)).toEqual([
      { sound: "chips", at: 0 },
      { sound: "card", at: 0 },
    ]);
  });

  it("deals one card on a hit", () => {
    const s = table({ player: ["2", "3"], dealerUp: "9", dealerHole: "7" });
    expect(soundCues(s, after(s, { type: "hit" }), NORMAL)).toEqual([{ sound: "card", at: 0 }]);
  });

  it("flips the hole card on a stand, then pays a win with chips and a chime", () => {
    const s = table({ player: ["10", "9"], dealerUp: "10", dealerHole: "8" });
    expect(soundCues(s, after(s, { type: "stand" }), NORMAL)).toEqual([
      { sound: "flip", at: 546 },
      { sound: "payout", at: 782 },
      { sound: "win", at: 782 },
    ]);
  });

  it("plays the lose tone when the dealer beats you", () => {
    const s = table({ player: ["10", "7"], dealerUp: "10", dealerHole: "9" });
    expect(soundCues(s, after(s, { type: "stand" }), NORMAL)).toEqual([
      { sound: "flip", at: 546 },
      { sound: "lose", at: 782 },
    ]);
  });

  it("plays the push tick on a tie", () => {
    const s = table({ player: ["10", "8"], dealerUp: "10", dealerHole: "8" });
    expect(soundCues(s, after(s, { type: "stand" }), NORMAL).at(-1)).toEqual({ sound: "push", at: 782 });
  });

  it("pays a natural blackjack straight off the deal with the big payout", () => {
    const before = table();
    const dealt = after(before, { type: "deal", bet: 10, rig: { player: ["A", "K"], dealerUp: "9", dealerHole: "7" } });
    expect(soundCues(before, dealt, NORMAL)).toEqual([
      { sound: "chips", at: 0 },
      { sound: "card", at: 0 },
      { sound: "card", at: 182 },
      { sound: "card", at: 364 },
      { sound: "flip", at: 546 },
      { sound: "payout-big", at: 782 },
      { sound: "blackjack", at: 782 },
    ]);
  });

  it("clacks chips and deals the card when you double", () => {
    const s = table({ player: ["5", "6"], dealerUp: "6", dealerHole: "10" });
    expect(soundCues(s, after(s, { type: "double" }), NORMAL).slice(0, 2)).toEqual([
      { sound: "chips", at: 0 },
      { sound: "card", at: 0 },
    ]);
  });

  it("clacks chips and deals the next card when you split", () => {
    const s = table({ player: ["8", "8"], dealerUp: "6", dealerHole: "10" });
    expect(soundCues(s, after(s, { type: "split" }), NORMAL)).toEqual([
      { sound: "chips", at: 0 },
      { sound: "card", at: 0 },
    ]);
  });

  it("spaces out cards that land together so each one is heard", () => {
    // Split aces get one card each at once, then the round settles.
    const s = table({ player: ["A", "A"], dealerUp: "6", dealerHole: "10" });
    expect(soundCues(s, after(s, { type: "split" }), NORMAL).slice(0, 3)).toEqual([
      { sound: "chips", at: 0 },
      { sound: "card", at: 0 },
      { sound: "card", at: 90 },
    ]);
  });

  it("clacks chips when you raise the bet between hands, and stays quiet when you lower it", () => {
    const s = table();
    expect(soundCues(s, { ...s, bet: 35 }, NORMAL)).toEqual([{ sound: "chips", at: 0 }]);
    expect(soundCues(s, { ...s, bet: 5 }, NORMAL)).toEqual([]);
  });
});
