export const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export type Rank = (typeof RANKS)[number];
export const SUITS = ["S", "H", "D", "C"] as const;
export type Suit = (typeof SUITS)[number];

export interface Card {
  readonly rank: Rank;
  readonly suit: Suit;
  /** Unique within a shoe — handy as a React key. */
  readonly id: number;
}

/** Strategy-relevant value: 2–10 are face value, J/Q/K are 10, A is 11 (soft) or 1. */
export type CardValue = 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export function cardValue(rank: Rank): CardValue {
  if (rank === "A") return 11;
  if (rank === "J" || rank === "Q" || rank === "K") return 10;
  return Number(rank) as CardValue;
}

/** Hi-Lo tag: 2–6 = +1, 7–9 = 0, 10/A = −1. */
export function hiLo(rank: Rank): -1 | 0 | 1 {
  const v = cardValue(rank);
  if (v <= 6) return 1;
  if (v >= 10) return -1;
  return 0;
}

export function valueLabel(v: CardValue): string {
  return v === 11 ? "A" : String(v);
}
