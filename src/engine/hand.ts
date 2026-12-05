import { cardValue, type Card, type Rank } from "./cards";

export interface HandTotal {
  total: number;
  /** True when an ace is currently counted as 11. */
  soft: boolean;
}

export function totalOfRanks(ranks: readonly Rank[]): HandTotal {
  let total = 0;
  let aces = 0;
  for (const r of ranks) {
    const v = cardValue(r);
    if (v === 11) {
      aces++;
      total += 1;
    } else total += v;
  }
  if (aces > 0 && total + 10 <= 21) return { total: total + 10, soft: true };
  return { total, soft: false };
}

export function handTotal(cards: readonly Card[]): HandTotal {
  return totalOfRanks(cards.map((c) => c.rank));
}

export function isNatural(cards: readonly Card[]): boolean {
  return cards.length === 2 && handTotal(cards).total === 21;
}

export function isPair(cards: readonly Card[]): boolean {
  return cards.length === 2 && cardValue(cards[0].rank) === cardValue(cards[1].rank);
}

export function formatTotal(t: HandTotal): string {
  if (t.soft && t.total < 21) return `${t.total - 10}/${t.total}`;
  return String(t.total);
}
