export type DeckCount = 1 | 2 | 4 | 6 | 8;
export type DoubleRule = "any" | "9-11" | "10-11";
export type SurrenderRule = "none" | "late" | "early";
/** Payout multiplier on a natural: 3:2 = 1.5, 6:5 = 1.2, even money = 1. */
export type BlackjackPayout = 1.5 | 1.2 | 1;

export interface Rules {
  decks: DeckCount;
  /** Fraction of the shoe dealt before the cut card comes out (0.5–0.9). */
  penetration: number;
  dealerHitsSoft17: boolean;
  doubleOn: DoubleRule;
  doubleAfterSplit: boolean;
  resplitAces: boolean;
  hitSplitAces: boolean;
  /** Maximum number of hands a player can split into. */
  maxHands: 2 | 3 | 4;
  surrender: SurrenderRule;
  /** US-style hole-card peek. Off = European no-hole-card: dealer BJ takes all bets. */
  dealerPeeks: boolean;
  insurance: boolean;
  blackjackPayout: BlackjackPayout;
}

export const DEFAULT_RULES: Rules = {
  decks: 6,
  penetration: 0.75,
  dealerHitsSoft17: true,
  doubleOn: "any",
  doubleAfterSplit: true,
  resplitAces: false,
  hitSplitAces: false,
  maxHands: 4,
  surrender: "late",
  dealerPeeks: true,
  insurance: true,
  blackjackPayout: 1.5,
};

export interface RulePreset {
  id: string;
  name: string;
  blurb: string;
  rules: Rules;
}

export const RULE_PRESETS: RulePreset[] = [
  {
    id: "vegas-shoe",
    name: "Vegas Shoe",
    blurb: "6 decks · H17 · DAS · Late surrender · 3:2",
    rules: DEFAULT_RULES,
  },
  {
    id: "vegas-strip",
    name: "Strip Classic",
    blurb: "6 decks · S17 · DAS · Late surrender · 3:2",
    rules: { ...DEFAULT_RULES, dealerHitsSoft17: false },
  },
  {
    id: "single-deck",
    name: "Single Deck Pitch",
    blurb: "1 deck · H17 · no DAS · no surrender · 3:2",
    rules: { ...DEFAULT_RULES, decks: 1, penetration: 0.6, doubleAfterSplit: false, surrender: "none", maxHands: 2 },
  },
  {
    id: "double-deck",
    name: "Double Deck",
    blurb: "2 decks · S17 · DAS · no surrender · 3:2",
    rules: { ...DEFAULT_RULES, decks: 2, penetration: 0.65, dealerHitsSoft17: false, surrender: "none" },
  },
  {
    id: "european",
    name: "European No-Hole",
    blurb: "6 decks · S17 · no peek · DAS · no surrender",
    rules: { ...DEFAULT_RULES, dealerHitsSoft17: false, dealerPeeks: false, surrender: "none" },
  },
  {
    id: "atlantic-city",
    name: "Atlantic City",
    blurb: "8 decks · S17 · DAS · Late surrender · 3:2",
    rules: { ...DEFAULT_RULES, decks: 8, dealerHitsSoft17: false },
  },
  {
    id: "six-five",
    name: "6:5 Trap",
    blurb: "6 decks · H17 · 6:5 naturals — see what it costs",
    rules: { ...DEFAULT_RULES, blackjackPayout: 1.2, surrender: "none" },
  },
];

/** Short human label, e.g. "6D H17 DAS LS 3:2". */
export function rulesLabel(r: Rules): string {
  const parts = [
    `${r.decks}D`,
    r.dealerHitsSoft17 ? "H17" : "S17",
    r.doubleAfterSplit ? "DAS" : "NDAS",
    r.surrender === "late" ? "LS" : r.surrender === "early" ? "ES" : null,
    r.dealerPeeks ? null : "ENHC",
    r.blackjackPayout === 1.5 ? "3:2" : r.blackjackPayout === 1.2 ? "6:5" : "1:1",
  ];
  return parts.filter(Boolean).join(" ");
}
