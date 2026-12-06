/**
 * Expected-value calculator, infinite-deck model.
 *
 * Exact for an infinite shoe and very close (within ~0.01 per unit) for 6–8 decks.
 * Used to put a price tag on each decision: "this mistake cost you 0.07 bets".
 * The strategy *chart* is still the source of truth for what's correct; EVs measure how much it matters.
 */
import { cardValue, type Rank } from "@/engine/cards";
import type { PlayerAction } from "@/engine/game";
import type { Rules } from "@/engine/rules";
import type { Situation } from "./advisor";

/** Card values 1..10 (1 = ace) with infinite-deck probabilities. */
const DRAWS: readonly [number, number][] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => [v, v === 10 ? 4 / 13 : 1 / 13]);

export interface DealerOutcomes {
  17: number;
  18: number;
  19: number;
  20: number;
  21: number;
  bust: number;
  /** Only non-zero when the dealer does not peek (European no-hole-card). */
  blackjack: number;
}

const score = (hard: number, ace: boolean) => (ace && hard + 10 <= 21 ? { t: hard + 10, soft: true } : { t: hard, soft: false });

const toV = (r: Rank) => {
  const v = cardValue(r);
  return v === 11 ? 1 : v;
};

const cache = new Map<string, DealerOutcomes>();

/**
 * Final-total distribution for a dealer showing `up`.
 * With a peek, it is conditioned on the dealer *not* having blackjack (that's the world you make decisions in).
 */
export function dealerOutcomes(up: Rank, rules: Pick<Rules, "dealerHitsSoft17" | "dealerPeeks">, conditionOnPeek = rules.dealerPeeks): DealerOutcomes {
  const key = `${toV(up)}|${rules.dealerHitsSoft17}|${conditionOnPeek}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const memo = new Map<string, Record<string, number>>();
  const finish = (hard: number, ace: boolean): Record<string, number> => {
    const k = `${hard}|${ace}`;
    const m = memo.get(k);
    if (m) return m;
    const { t, soft } = score(hard, ace);
    let out: Record<string, number>;
    if (t > 21) out = { bust: 1 };
    else if (t > 17 || (t === 17 && !(soft && rules.dealerHitsSoft17))) out = { [t]: 1 };
    else {
      out = {};
      for (const [v, p] of DRAWS) {
        const sub = finish(hard + v, ace || v === 1);
        for (const [o, q] of Object.entries(sub)) out[o] = (out[o] ?? 0) + p * q;
      }
    }
    memo.set(k, out);
    return out;
  };

  const u = toV(up);
  const acc: Record<string, number> = {};
  let mass = 0;
  for (const [v, p] of DRAWS) {
    const natural = (u === 1 && v === 10) || (u === 10 && v === 1);
    if (natural) {
      if (conditionOnPeek) continue;
      acc.blackjack = (acc.blackjack ?? 0) + p;
      mass += p;
      continue;
    }
    mass += p;
    for (const [o, q] of Object.entries(finish(u + v, u === 1 || v === 1))) acc[o] = (acc[o] ?? 0) + p * q;
  }
  const out: DealerOutcomes = { 17: 0, 18: 0, 19: 0, 20: 0, 21: 0, bust: 0, blackjack: 0 };
  for (const [o, q] of Object.entries(acc)) (out as unknown as Record<string, number>)[o] = q / mass;
  cache.set(key, out);
  return out;
}

/** Probability the dealer has blackjack given the upcard (before any peek). */
export function dealerBlackjackChance(up: Rank): number {
  const u = toV(up);
  return u === 1 ? 4 / 13 : u === 10 ? 1 / 13 : 0;
}

function standEV(t: number, d: DealerOutcomes): number {
  if (t > 21) return -1;
  let ev = d.bust - d.blackjack;
  for (const dt of [17, 18, 19, 20, 21] as const) ev += t > dt ? d[dt] : t < dt ? -d[dt] : 0;
  // Player totals under 17 lose to every made dealer hand.
  return ev;
}

export type ActionEVs = Partial<Record<PlayerAction, number>>;

function makeSolver(d: DealerOutcomes) {
  const memo = new Map<string, number>();
  /** Best EV of a hand you may hit or stand (no more doubling). */
  const play = (hard: number, ace: boolean): number => {
    const { t } = score(hard, ace);
    if (t > 21) return -1;
    if (t === 21) return standEV(21, d);
    const k = `${hard}|${ace}`;
    const m = memo.get(k);
    if (m !== undefined) return m;
    const best = Math.max(standEV(t, d), hitEV(hard, ace));
    memo.set(k, best);
    return best;
  };
  const hitEV = (hard: number, ace: boolean) => DRAWS.reduce((s, [v, p]) => s + p * play(hard + v, ace || v === 1), 0);
  const doubleEV = (hard: number, ace: boolean) => 2 * DRAWS.reduce((s, [v, p]) => s + p * standEV(score(hard + v, ace || v === 1).t, d), 0);
  return { play, hitEV, doubleEV };
}

function doubleAllowed(rules: Rules, hard: number, ace: boolean): boolean {
  const { t, soft } = score(hard, ace);
  if (rules.doubleOn === "any") return true;
  if (soft) return false;
  return rules.doubleOn === "9-11" ? t >= 9 && t <= 11 : t >= 10 && t <= 11;
}

/** EV per unit of the original bet for every available action. */
export function evForActions(s: Situation): ActionEVs {
  const { rules } = s;
  const d = dealerOutcomes(s.dealerUp, rules);
  const solver = makeSolver(d);
  const vals = s.cards.map(toV);
  const hard = vals.reduce((a, b) => a + b, 0);
  const ace = vals.includes(1);
  const { t } = score(hard, ace);

  const out: ActionEVs = {
    stand: standEV(t, d),
    hit: solver.hitEV(hard, ace),
  };
  if (s.canDouble) out.double = solver.doubleEV(hard, ace);

  if (s.canSplit && vals.length === 2 && vals[0] === vals[1]) {
    const v = vals[0];
    const aces = v === 1;
    // Each split hand starts from one card. Resplits are ignored (a small, conservative approximation).
    const oneHand = DRAWS.reduce((sum, [c, p]) => {
      const h = v + c;
      const a = aces || c === 1;
      let best: number;
      if (aces && !rules.hitSplitAces) best = standEV(score(h, a).t, d);
      else {
        best = solver.play(h, a);
        if (rules.doubleAfterSplit && doubleAllowed(rules, h, a)) best = Math.max(best, solver.doubleEV(h, a));
      }
      return sum + p * best;
    }, 0);
    out.split = 2 * oneHand;
  }
  if (s.canSurrender) {
    // Without a peek, a late surrender still loses the whole bet to a dealer blackjack.
    const pbj = rules.surrender === "late" && !rules.dealerPeeks ? dealerBlackjackChance(s.dealerUp) : 0;
    out.surrender = -0.5 * (1 - pbj) - pbj;
  }

  // Early surrender is decided before the peek, so compare against EVs that include the dealer-blackjack risk.
  if (rules.surrender === "early" && rules.dealerPeeks && s.canSurrender) {
    const pbj = dealerBlackjackChance(s.dealerUp);
    for (const k of Object.keys(out) as PlayerAction[]) if (k !== "surrender") out[k] = pbj * -1 + (1 - pbj) * out[k]!;
  }
  return out;
}

/** How much EV (in units of the original bet) a choice gave up versus the best available choice. */
export function evLoss(evs: ActionEVs, chosen: PlayerAction, recommended: PlayerAction): number {
  const best = evs[recommended];
  const got = evs[chosen];
  if (best === undefined || got === undefined) return 0;
  return Math.max(0, best - got);
}
