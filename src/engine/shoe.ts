import { hiLo, RANKS, SUITS, type Card, type Rank } from "./cards";

export type Rng = () => number;

/** Small, fast, seedable PRNG so rounds are reproducible in tests and replays. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Shoe {
  readonly decks: number;
  /** Cards remaining to be dealt, top of shoe = index 0. */
  readonly cards: readonly Card[];
  readonly totalCards: number;
  /** When `cards.length` falls to this many or fewer, the cut card has come out. */
  readonly cutRemaining: number;
  /** Hi-Lo running count of every card the player has *seen*. */
  readonly runningCount: number;
  readonly seed: number;
}

export function buildShoe(decks: number, penetration: number, seed: number): Shoe {
  const rng = mulberry32(seed);
  const cards: Card[] = [];
  let id = 0;
  for (let d = 0; d < decks; d++)
    for (const suit of SUITS) for (const rank of RANKS) cards.push({ rank, suit, id: id++ });
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const total = cards.length;
  return {
    decks,
    cards,
    totalCards: total,
    cutRemaining: Math.round(total * (1 - penetration)),
    runningCount: 0,
    seed,
  };
}

export function cutCardReached(shoe: Shoe): boolean {
  return shoe.cards.length <= shoe.cutRemaining;
}

export function penetrationUsed(shoe: Shoe): number {
  return 1 - shoe.cards.length / shoe.totalCards;
}

/** Draws the top card. `seen` = whether the player sees it now (hole card is not). */
export function draw(shoe: Shoe, seen = true): [Card, Shoe] {
  const [card, ...rest] = shoe.cards;
  if (!card) throw new Error("Shoe is empty");
  return [card, { ...shoe, cards: rest, runningCount: shoe.runningCount + (seen ? hiLo(card.rank) : 0) }];
}

/** Pulls a specific rank (first match) out of the shoe — used by the Scenario Lab to rig a spot. */
export function drawRank(shoe: Shoe, rank: Rank, seen = true): [Card, Shoe] {
  const idx = shoe.cards.findIndex((c) => c.rank === rank);
  if (idx === -1) {
    // Out of that rank: mint a fresh one rather than fail the drill.
    const card: Card = { rank, suit: SUITS[0], id: 100_000 + Math.floor(Math.random() * 1e6) };
    return [card, { ...shoe, runningCount: shoe.runningCount + (seen ? hiLo(rank) : 0) }];
  }
  const card = shoe.cards[idx];
  const rest = [...shoe.cards.slice(0, idx), ...shoe.cards.slice(idx + 1)];
  return [card, { ...shoe, cards: rest, runningCount: shoe.runningCount + (seen ? hiLo(card.rank) : 0) }];
}

export function revealCard(shoe: Shoe, card: Card): Shoe {
  return { ...shoe, runningCount: shoe.runningCount + hiLo(card.rank) };
}

export function decksRemaining(shoe: Shoe): number {
  return Math.max(shoe.cards.length / 52, 0.25);
}

export function trueCount(shoe: Shoe): number {
  return shoe.runningCount / decksRemaining(shoe);
}

/** Remaining cards by strategy value (10/J/Q/K pooled as "10"). Hole card counts as unseen. */
export function composition(shoe: Shoe, unseen: readonly Card[] = []): Record<string, number> {
  const out: Record<string, number> = { A: 0, "2": 0, "3": 0, "4": 0, "5": 0, "6": 0, "7": 0, "8": 0, "9": 0, "10": 0 };
  for (const c of [...shoe.cards, ...unseen]) {
    const k = c.rank === "J" || c.rank === "Q" || c.rank === "K" ? "10" : c.rank;
    out[k]++;
  }
  return out;
}
