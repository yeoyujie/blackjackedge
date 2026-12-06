import { describe, expect, it } from "vitest";
import { createGame, gameReducer, legalActions, type GameState } from "./game";
import { DEFAULT_RULES, type Rules } from "./rules";
import type { Rank } from "./cards";
import { adviceFor } from "@/session/table-store";

const rules = (over: Partial<Rules> = {}): Rules => ({ ...DEFAULT_RULES, ...over });

function rigged(player: Rank[], dealer: [Rank, Rank], over: Partial<Rules> = {}, bankroll = 1000): GameState {
  const g = createGame({ rules: rules(over), bankroll, seed: 7 });
  return gameReducer(g, { type: "deal", bet: 10, rig: { player: [player[0], player[1]], dealerUp: dealer[0], dealerHole: dealer[1] } });
}

describe("dealing", () => {
  it("deals two cards to player and dealer and takes the bet", () => {
    const g = gameReducer(createGame({ rules: rules(), bankroll: 1000, seed: 1 }), { type: "deal", bet: 25 });
    expect(g.hands).toHaveLength(1);
    expect(g.hands[0].cards).toHaveLength(2);
    expect(g.dealer).toHaveLength(2);
    expect(g.bankroll).toBe(975);
  });
});

describe("naturals and the peek", () => {
  it("pays 3:2 on a player blackjack immediately", () => {
    const g = rigged(["A", "K"], ["9", "7"]);
    expect(g.phase).toBe("settled");
    expect(g.hands[0].result).toBe("blackjack");
    expect(g.bankroll).toBe(1015);
  });

  it("pays 6:5 when the table pays 6:5", () => {
    const g = rigged(["A", "K"], ["9", "7"], { blackjackPayout: 1.2 });
    expect(g.bankroll).toBe(1012);
  });

  it("ends the round when the dealer peeks a blackjack under a ten", () => {
    const g = rigged(["10", "7"], ["K", "A"]);
    expect(g.phase).toBe("settled");
    expect(g.hands[0].result).toBe("lose");
    expect(g.bankroll).toBe(990);
  });

  it("offers insurance under an ace and pays 2:1 when the dealer has it", () => {
    let g = rigged(["10", "7"], ["A", "Q"]);
    expect(g.phase).toBe("insurance");
    g = gameReducer(g, { type: "insurance", take: true });
    expect(g.phase).toBe("settled");
    // -10 main bet, +10 insurance (5 at 2:1) → back to even
    expect(g.bankroll).toBe(1000);
  });

  it("pushes player blackjack against dealer blackjack", () => {
    let g = rigged(["A", "Q"], ["A", "K"]);
    g = gameReducer(g, { type: "insurance", take: false });
    expect(g.hands[0].result).toBe("push");
    expect(g.bankroll).toBe(1000);
  });
});

describe("player decisions", () => {
  it("busts the player on a hit past 21 without the dealer drawing", () => {
    let g = rigged(["10", "6"], ["7", "10"]);
    // Walk the shoe until a big card is on top, then hit into it.
    while (["A", "2", "3", "4", "5"].includes(g.shoe.cards[0].rank)) g = { ...g, shoe: { ...g.shoe, cards: g.shoe.cards.slice(1) } };
    g = gameReducer(g, { type: "hit" });
    expect(g.hands[0].result).toBe("bust");
    expect(g.dealer).toHaveLength(2);
    expect(g.bankroll).toBe(990);
  });

  it("doubles the bet, takes exactly one card and ends the hand", () => {
    let g = rigged(["6", "5"], ["6", "10"]);
    g = gameReducer(g, { type: "double" });
    expect(g.hands[0].cards).toHaveLength(3);
    expect(g.hands[0].bet).toBe(20);
    expect(g.phase).toBe("settled");
  });

  it("refuses a double on 9 when the table only doubles on 10–11", () => {
    const g = rigged(["5", "4"], ["6", "10"], { doubleOn: "10-11" });
    expect(legalActions(g).has("double")).toBe(false);
  });

  it("splits a pair into two hands, each with its own bet", () => {
    let g = rigged(["8", "8"], ["6", "10"]);
    g = gameReducer(g, { type: "split" });
    expect(g.hands).toHaveLength(2);
    expect(g.hands[0].cards).toHaveLength(2);
    expect(g.bankroll).toBe(980);
  });

  it("gives split aces one card each and no further action", () => {
    let g = rigged(["A", "A"], ["6", "10"]);
    g = gameReducer(g, { type: "split" });
    expect(g.phase).toBe("settled");
    expect(g.hands.every((h) => h.cards.length === 2)).toBe(true);
  });

  it("blocks doubling after a split when DAS is off", () => {
    let g = rigged(["8", "8"], ["6", "10"], { doubleAfterSplit: false });
    g = gameReducer(g, { type: "split" });
    expect(legalActions(g).has("double")).toBe(false);
  });

  it("late surrender returns half the bet", () => {
    let g = rigged(["10", "6"], ["10", "9"]);
    g = gameReducer(g, { type: "surrender" });
    expect(g.hands[0].result).toBe("surrender");
    expect(g.bankroll).toBe(995);
  });

  it("does not offer surrender when the table has none", () => {
    const g = rigged(["10", "6"], ["10", "9"], { surrender: "none" });
    expect(legalActions(g).has("surrender")).toBe(false);
  });

  it("early surrender beats a dealer blackjack for half the bet", () => {
    let g = rigged(["10", "6"], ["K", "A"], { surrender: "early" });
    expect(g.phase).toBe("player");
    g = gameReducer(g, { type: "surrender" });
    expect(g.bankroll).toBe(995);
  });
});

describe("re-splitting aces", () => {
  /** Puts these ranks on top of the shoe, in draw order. */
  const stack = (g: GameState, ranks: Rank[]): GameState => ({
    ...g,
    shoe: { ...g.shoe, cards: [...ranks.map((rank, i) => ({ rank, suit: "S" as const, id: 900_000 + i })), ...g.shoe.cards] },
  });
  const adviceIsLegal = (g: GameState) => {
    const help = adviceFor(g);
    return !help || legalActions(g).has(help.advice.action);
  };

  it("lets an ace drawn onto a split ace be split again, and the coach says split", () => {
    let g = stack(rigged(["A", "A"], ["6", "10"], { resplitAces: true }), ["A", "5", "7", "8"]);
    g = gameReducer(g, { type: "split" });
    expect(g.hands[0].cards.map((c) => c.rank)).toEqual(["A", "A"]);
    expect(legalActions(g)).toEqual(new Set(["stand", "split"]));
    expect(adviceFor(g)?.advice.action).toBe("split");
    g = gameReducer(g, { type: "split" });
    expect(g.hands).toHaveLength(3);
    expect(g.phase).toBe("settled");
  });

  it("stands split aces that cannot be split again once the table's hand limit is reached", () => {
    let g = stack(rigged(["A", "A"], ["6", "10"], { resplitAces: true, maxHands: 2 }), ["A", "9"]);
    g = gameReducer(g, { type: "split" });
    expect(g.phase).toBe("settled");
    expect(g.hands.map((h) => h.cards.length)).toEqual([2, 2]);
  });

  it("stands split aces that cannot be split again because the bankroll is short", () => {
    let g = stack(rigged(["A", "A"], ["6", "10"], { resplitAces: true }, 20), ["A", "9"]);
    g = gameReducer(g, { type: "split" });
    expect(g.phase).toBe("settled");
  });

  it("never advises an illegal play on split aces", () => {
    for (const over of [{ resplitAces: true }, { resplitAces: true, maxHands: 2 as const }, { resplitAces: true, hitSplitAces: true }, {}]) {
      let g = stack(rigged(["A", "A"], ["6", "10"], over), ["A", "A", "A", "5", "6", "7", "8", "9"]);
      g = gameReducer(g, { type: "split" });
      while (g.phase === "player") {
        expect(adviceIsLegal(g)).toBe(true);
        g = gameReducer(g, { type: adviceFor(g)!.advice.action });
      }
    }
  });
});

describe("dealer play", () => {
  it("dealer hits soft 17 under H17 and stands under S17", () => {
    const h17 = gameReducer(rigged(["10", "8"], ["A", "6"], { insurance: false }), { type: "stand" });
    const s17 = gameReducer(rigged(["10", "8"], ["A", "6"], { insurance: false, dealerHitsSoft17: false }), { type: "stand" });
    expect(h17.dealer.length).toBeGreaterThan(2);
    expect(s17.dealer).toHaveLength(2);
    expect(s17.hands[0].result).toBe("win");
  });

  it("without a hole-card peek, a dealer blackjack takes doubled bets too", () => {
    let g = rigged(["6", "5"], ["10", "A"], { dealerPeeks: false });
    expect(g.phase).toBe("player");
    g = gameReducer(g, { type: "double" });
    expect(g.hands[0].result).toBe("lose");
    expect(g.bankroll).toBe(980);
  });

  it("without a peek, a late surrender loses the whole bet to a dealer blackjack", () => {
    let g = rigged(["10", "6"], ["10", "A"], { dealerPeeks: false, surrender: "late" });
    g = gameReducer(g, { type: "surrender" });
    expect(g.hands[0].result).toBe("lose");
    expect(g.bankroll).toBe(990);
  });

  it("without a peek, late surrender still returns half the bet when the dealer has no blackjack", () => {
    let g = rigged(["10", "6"], ["10", "9"], { dealerPeeks: false, surrender: "late" });
    g = gameReducer(g, { type: "surrender" });
    expect(g.bankroll).toBe(995);
  });

  it("without a peek, early surrender returns half the bet even against a dealer blackjack", () => {
    let g = rigged(["10", "6"], ["10", "A"], { dealerPeeks: false, surrender: "early" });
    g = gameReducer(g, { type: "surrender" });
    expect(g.bankroll).toBe(995);
  });
});

describe("the shoe", () => {
  it("reshuffles at the start of the round after the cut card comes out", () => {
    let g = createGame({ rules: rules({ decks: 1, penetration: 0.5 }), bankroll: 100000, seed: 3 });
    let reshuffled = false;
    for (let i = 0; i < 30 && !reshuffled; i++) {
      g = gameReducer(g, { type: "deal", bet: 1 });
      if (g.phase === "insurance") g = gameReducer(g, { type: "insurance", take: false });
      while (g.phase === "player") g = gameReducer(g, { type: "stand" });
      if (i > 0 && g.freshShoe) reshuffled = true;
      expect(g.shoe.cards.length).toBeGreaterThan(0);
    }
    expect(reshuffled).toBe(true);
  });

  it("never lets a bet exceed the bankroll", () => {
    const g = gameReducer(createGame({ rules: rules(), bankroll: 5, seed: 1 }), { type: "deal", bet: 10 });
    expect(g.phase).toBe("betting");
  });
});
