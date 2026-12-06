import { roundNet, type GameState } from "@/engine/game";
import { dealTiming } from "@/session/deal-timing";

/** Recorded table sounds (cards, chips) and synthesized outcome chimes. */
export type SoundId = "card" | "flip" | "chips" | "payout" | "payout-big" | "win" | "blackjack" | "lose" | "push";

export interface Cue {
  sound: SoundId;
  /** Milliseconds from now, matching the table's card animations. */
  at: number;
}

interface Snapshot {
  game: GameState;
  bet: number;
}

/** Cards that land at the same moment are spread this far apart so each one is heard. */
const SPREAD_MS = 90;

const playerCards = (g: GameState) => g.hands.reduce((n, h) => n + h.cards.length, 0);
const staked = (g: GameState) => g.hands.reduce((n, h) => n + h.bet * (h.doubled ? 2 : 1), 0) + g.insuranceBet;

/**
 * The sounds a change at the table should make, timed to its card animations.
 * Pure: compares the table before and after one action.
 */
export function soundCues(prev: Snapshot, next: Snapshot, ms: number): Cue[] {
  const g = next.game;
  const t = dealTiming(g, ms);
  const cues: Cue[] = [];
  const newRound = g.roundId !== prev.game.roundId;

  if (newRound) {
    cues.push({ sound: "chips", at: 0 });
    // Dealing order: player, dealer up, player, dealer hole (which turns over at once on a natural).
    const [p1, p2] = t.player(0);
    cues.push({ sound: "card", at: p1 }, { sound: "card", at: t.dealer[0] }, { sound: "card", at: p2 });
    cues.push({ sound: g.holeRevealed ? "flip" : "card", at: t.dealer[1] });
  } else {
    if (prev.game.phase === g.phase && (g.phase === "betting" || g.phase === "settled")) {
      if (next.bet > prev.bet) cues.push({ sound: "chips", at: 0 });
      return cues;
    }
    if (staked(g) > staked(prev.game)) cues.push({ sound: "chips", at: 0 });
    const dealt = playerCards(g) - playerCards(prev.game);
    for (let k = 0; k < dealt; k++) cues.push({ sound: "card", at: k * SPREAD_MS });
    if (g.holeRevealed && !prev.game.holeRevealed) cues.push({ sound: "flip", at: t.dealer[1] });
    for (let i = Math.max(2, prev.game.dealer.length); i < g.dealer.length; i++) cues.push({ sound: "card", at: t.dealer[i] });
  }

  if (g.phase === "settled" && (newRound || prev.game.phase !== "settled")) cues.push(...outcome(g, t.result));
  return dedupe(cues);
}

function outcome(g: GameState, at: number): Cue[] {
  const net = roundNet(g);
  if (net > 0 && g.hands.some((h) => h.result === "blackjack"))
    return [
      { sound: "payout-big", at },
      { sound: "blackjack", at },
    ];
  if (net > 0)
    return [
      { sound: "payout", at },
      { sound: "win", at },
    ];
  if (net < 0) return [{ sound: "lose", at }];
  return [{ sound: "push", at }];
}

/** At instant speed every card lands at 0 ms: one sound reads better than a pile-up. */
function dedupe(cues: Cue[]): Cue[] {
  const seen = new Set<string>();
  return cues.filter((c) => {
    const k = `${c.sound}@${c.at}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
