import { cardValue, type CardValue, type Rank } from "@/engine/cards";
import type { PlayerAction } from "@/engine/game";
import { totalOfRanks } from "@/engine/hand";
import type { Rules } from "@/engine/rules";

/**
 * Chart codes, as printed on standard basic-strategy cards:
 * H hit · S stand · Dh double else hit · Ds double else stand · P split ·
 * Rh surrender else hit · Rs surrender else stand · Rp surrender else split
 */
export type ChartCode = "H" | "S" | "Dh" | "Ds" | "P" | "Rh" | "Rs" | "Rp";

export type SpotType = "pair" | "soft" | "hard-stiff" | "hard-double" | "hard-low" | "hard-pat" | "insurance";

export const SPOT_LABELS: Record<SpotType, string> = {
  pair: "Pairs",
  soft: "Soft hands",
  "hard-stiff": "Stiff 12–16",
  "hard-double": "Doubling 9–11",
  "hard-low": "Low hard ≤8",
  "hard-pat": "Pat 17+",
  insurance: "Insurance",
};

export interface Situation {
  cards: readonly Rank[];
  dealerUp: Rank;
  rules: Rules;
  canDouble: boolean;
  canSplit: boolean;
  canSurrender: boolean;
}

export interface Advice {
  action: PlayerAction;
  code: ChartCode;
  spot: SpotType;
  /** e.g. "Soft 18 vs 9" */
  label: string;
  /** One-line plain-English reason (newcomer friendly). */
  why: string;
  /** Set when the chart's first choice is not available and we fell back. */
  fallback?: string;
}

type DeckGroup = "single" | "double" | "multi";
const group = (r: Rules): DeckGroup => (r.decks === 1 ? "single" : r.decks === 2 ? "double" : "multi");
const between = (x: number, lo: number, hi: number) => x >= lo && x <= hi;

// ---------- the chart ----------

function hardCode(t: number, up: CardValue, r: Rules): ChartCode {
  const g = group(r);
  const h17 = r.dealerHitsSoft17;
  if (t <= 8) return g === "single" && t === 8 && between(up, 5, 6) ? "Dh" : "H";
  if (t === 9) return between(up, 3, 6) || (g !== "multi" && up === 2) ? "Dh" : "H";
  if (t === 10) return up <= 9 ? "Dh" : "H";
  if (t === 11) return up <= 10 || h17 || g !== "multi" ? "Dh" : "H";
  if (t === 12) return between(up, 4, 6) ? "S" : "H";
  if (t <= 16) return up <= 6 ? "S" : "H";
  return "S";
}

function lateSurrender(t: number, up: CardValue, r: Rules): boolean {
  const h17 = r.dealerHitsSoft17;
  const g = group(r);
  if (t === 16) return up === 10 || up === 11 || (up === 9 && (g === "multi" || (g === "double" && h17)));
  if (t === 15) return up === 10 || (up === 11 && h17);
  if (t === 17) return up === 11 && h17;
  return false;
}

function earlySurrender(t: number, up: CardValue): boolean {
  if (up === 11) return between(t, 5, 7) || between(t, 12, 17);
  if (up === 10) return between(t, 14, 16);
  return false;
}

function softCode(t: number, up: CardValue, r: Rules): ChartCode {
  const g = group(r);
  const h17 = r.dealerHitsSoft17;
  if (t <= 14) return (g === "single" ? between(up, 4, 6) : between(up, 5, 6)) ? "Dh" : "H";
  if (t <= 16) return between(up, 4, 6) ? "Dh" : "H";
  if (t === 17) return between(up, g === "single" ? 2 : 3, 6) ? "Dh" : "H";
  if (t === 18) {
    if (between(up, 3, 6)) return "Ds";
    if (up === 2) return h17 && g !== "single" ? "Ds" : "S";
    if (up === 7 || up === 8) return "S";
    if (up === 11) return g === "single" && !h17 ? "S" : "H";
    return "H";
  }
  if (t === 19) return up === 6 && (h17 || g === "single") ? "Ds" : "S";
  return "S";
}

/** Returns null when the pair should be played as a regular total. */
function pairCode(v: CardValue, up: CardValue, r: Rules): ChartCode | null {
  const das = r.doubleAfterSplit;
  const g = group(r);
  switch (v) {
    case 11:
      return "P";
    case 10:
    case 5:
      return null;
    case 9:
      return between(up, 2, 6) || up === 8 || up === 9 ? "P" : "S";
    case 8:
      return up === 11 && r.dealerHitsSoft17 && r.surrender === "late" && g === "multi" ? "Rp" : "P";
    case 7:
      if (up <= 7) return "P";
      if (g === "single" && up === 8 && das) return "P";
      if (g === "single" && up === 10) return r.surrender !== "none" ? "Rs" : "S";
      return null;
    case 6:
      if (between(up, 3, 6)) return "P";
      if (up === 2) return das ? "P" : null;
      if (up === 7 && g === "single" && das) return "P";
      return null;
    case 4:
      if (!das) return null;
      return between(up, g === "single" ? 4 : 5, 6) ? "P" : null;
    case 3:
      if (between(up, 4, 7)) return "P";
      if (between(up, 2, 3)) return das ? "P" : null;
      if (up === 8 && g === "single" && das) return "P";
      return null;
    case 2:
      if (between(up, 4, 7)) return "P";
      if (between(up, 2, 3)) return das ? "P" : null;
      return null;
  }
}

export function chartCode(s: Situation): { code: ChartCode; spot: SpotType } {
  const up = cardValue(s.dealerUp);
  const { total, soft } = totalOfRanks(s.cards);
  const two = s.cards.length === 2;
  const pair = two && cardValue(s.cards[0]) === cardValue(s.cards[1]);
  const r = s.rules;

  if (pair && s.canSplit) {
    const v = cardValue(s.cards[0]);
    if (r.surrender === "early" && s.canSurrender && v !== 11 && earlySurrender(v * 2, up))
      return { code: "Rp", spot: "pair" };
    const pc = pairCode(v, up, r);
    if (pc) return { code: pc, spot: "pair" };
  }

  if (soft && total < 21) return { code: softCode(total, up, r), spot: "soft" };

  const spot: SpotType = total >= 17 ? "hard-pat" : total >= 12 ? "hard-stiff" : total >= 9 ? "hard-double" : "hard-low";
  const base = hardCode(total, up, r);
  if (two && s.canSurrender) {
    if (r.surrender === "early" && earlySurrender(total, up)) return { code: base === "S" ? "Rs" : "Rh", spot };
    if (r.surrender !== "none" && lateSurrender(total, up, r)) return { code: base === "S" ? "Rs" : "Rh", spot };
  }
  return { code: base, spot };
}

function resolve(code: ChartCode, s: Situation): { action: PlayerAction; fallback?: string } {
  switch (code) {
    case "H":
      return { action: "hit" };
    case "S":
      return { action: "stand" };
    case "P":
      return { action: "split" };
    case "Dh":
      return s.canDouble ? { action: "double" } : { action: "hit", fallback: "Doubling isn't allowed here, so hit." };
    case "Ds":
      return s.canDouble ? { action: "double" } : { action: "stand", fallback: "Doubling isn't allowed here, so stand." };
    case "Rh":
      return s.canSurrender ? { action: "surrender" } : { action: "hit", fallback: "Surrender isn't available, so hit." };
    case "Rs":
      return s.canSurrender ? { action: "surrender" } : { action: "stand", fallback: "Surrender isn't available, so stand." };
    case "Rp":
      return s.canSurrender ? { action: "surrender" } : { action: "split", fallback: "Surrender isn't available, so split." };
  }
}

export function handLabel(cards: readonly Rank[], up: Rank): string {
  const { total, soft } = totalOfRanks(cards);
  const two = cards.length === 2;
  const vs = `vs ${up === "J" || up === "Q" || up === "K" ? "10" : up}`;
  if (two && cardValue(cards[0]) === cardValue(cards[1])) {
    const r = cardValue(cards[0]);
    const n = r === 11 ? "A" : String(r);
    return `${n},${n} ${vs}`;
  }
  return `${soft && total < 21 ? "Soft" : "Hard"} ${total} ${vs}`;
}

export function bestPlay(s: Situation): Advice {
  const { code, spot } = chartCode(s);
  const { action, fallback } = resolve(code, s);
  return { action, code, spot, label: handLabel(s.cards, s.dealerUp), why: explain(s, action, spot), fallback };
}

// ---------- plain-English reasoning ----------

const WEAK = (up: CardValue) => up >= 2 && up <= 6;

function explain(s: Situation, action: PlayerAction, spot: SpotType): string {
  const up = cardValue(s.dealerUp);
  const { total, soft } = totalOfRanks(s.cards);
  const upName = up === 11 ? "an Ace" : up === 10 ? "a 10" : `a ${up}`;
  const pairV = cardValue(s.cards[0]);

  if (action === "surrender")
    return `Against ${upName} your ${total} wins well under 25% of the time. Surrender caps the loss at half a bet, which is cheaper than playing it out.`;

  if (spot === "pair" && action === "split") {
    if (pairV === 11) return "Two aces make a weak soft 12, but each ace alone is the best starting card in the game. Always split them.";
    if (pairV === 8)
      return "16 is the worst total in blackjack. Splitting turns it into two hands starting at 8, which lose far less even against strong upcards.";
    if (pairV === 9)
      return `18 is good but not great against ${upName}. Two hands starting at 9 earn more here. (Against a 7 you stand: 18 already beats the dealer's likely 17.)`;
    if (WEAK(up))
      return `The dealer's ${up} is a bust card, so you want more money on the table. Splitting doubles your action while the dealer is weak.`;
    return `Each ${pairV} is a better start than the pair's total of ${pairV * 2} against ${upName}.`;
  }

  if (action === "double") {
    if (soft)
      return `A soft ${total} can't bust on one card, and the dealer's ${up} busts about 40% of the time. Doubling puts twice the money on a spot where you're ahead.`;
    if (total === 11) return `11 is the best doubling total, because any 10-value card (4 of 13 ranks) makes 21. You're the favorite here, so get more money in.`;
    return `With ${total}, a 10-value card lands you on a strong ${total + 10}, and the dealer's ${up} is weak. Doubling gets more money in while you're the favorite.`;
  }

  if (action === "stand") {
    if (total >= 17 && !soft) return `${total} is a made hand. Hitting busts too often to be worth it.`;
    if (soft && total >= 18)
      return total === 18
        ? `Soft 18 already beats or ties the dealer's most likely finish against ${upName}, and a hit can make it worse.`
        : `Soft ${total} is a winning total. Don't touch it.`;
    if (WEAK(up))
      return `Let the dealer bust. With ${upName} showing, the dealer has to draw and busts about ${bustPct(up)}% of the time. Hitting your ${total} risks busting first.`;
    return `Standing is best here.`;
  }

  // hit
  if (soft) return `Soft ${total} can't bust on one card, and it isn't strong enough to stand on against ${upName}. Take a free improvement.`;
  if (total >= 12 && total <= 16)
    return up >= 7
      ? `Assume the dealer's hole card is a 10: ${upName} likely makes ${Math.min(up + 10, 21)}. Your ${total} loses to that if you stand, so hitting loses less, even though it can bust.`
      : `With ${upName}, the dealer busts less often than you'd guess, and ${total} is low enough that a hit rarely busts. Hit.`;
  if (total <= 11) return `You can't bust from ${total}. Always take a card.`;
  return `Hitting is best here.`;
}

const BUST: Record<number, number> = { 2: 35, 3: 37, 4: 40, 5: 42, 6: 42, 7: 26, 8: 24, 9: 23, 10: 23, 11: 17 };
const bustPct = (up: CardValue) => BUST[up];
