/**
 * Plays a chosen spot out many times through the real game engine, forcing the first decision
 * and following basic strategy afterwards. Rounds where the dealer peeks a blackjack are excluded,
 * so results match the "dealer doesn't have blackjack" world you decide in.
 */
import type { Rank } from "@/engine/cards";
import { createGame, gameReducer, legalActions, roundNet, type GameState, type PlayerAction } from "@/engine/game";
import type { Rules } from "@/engine/rules";
import { bestPlay } from "./advisor";

export interface SimResult {
  action: PlayerAction;
  /** Rounds played. 0 when the action can't be taken from this deal (illegal, or the round settles on the deal). */
  n: number;
  win: number;
  push: number;
  lose: number;
  /** Average net per unit of the original bet. */
  ev: number;
}

export function simulateSpot(player: [Rank, Rank], up: Rank, rules: Rules, action: PlayerAction, n: number, seed = 1): SimResult {
  const r: Rules = { ...rules, insurance: false, decks: 8, penetration: 0.5 };
  let g: GameState = createGame({ rules: r, bankroll: 1e12, seed });
  let win = 0, push = 0, lose = 0, total = 0, done = 0, guard = 0;
  while (done < n && guard++ < n * 3) {
    g = gameReducer(g, { type: "deal", bet: 1, rig: { player, dealerUp: up } });
    if (g.phase === "settled") continue; // dealer (or player) natural: skip
    if (!legalActions(g).has(action)) break;
    g = gameReducer(g, { type: action });
    while (g.phase === "player") {
      const h = g.hands[g.active];
      const legal = legalActions(g);
      const a = bestPlay({
        cards: h.cards.map((c) => c.rank),
        dealerUp: up,
        rules: r,
        canDouble: legal.has("double"),
        canSplit: legal.has("split"),
        canSurrender: legal.has("surrender"),
      }).action;
      g = gameReducer(g, { type: legal.has(a) ? a : "stand" });
    }
    const net = roundNet(g);
    total += net;
    if (net > 0) win++;
    else if (net < 0) lose++;
    else push++;
    done++;
  }
  if (done === 0) return { action, n: 0, win: 0, push: 0, lose: 0, ev: 0 };
  return { action, n: done, win: win / done, push: push / done, lose: lose / done, ev: total / done };
}
