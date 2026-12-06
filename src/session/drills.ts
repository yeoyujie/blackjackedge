import type { Rank } from "@/engine/cards";
import type { Rig } from "@/engine/game";

export type HandKind = "hard" | "soft" | "pair";
export interface Spot {
  kind: HandKind;
  /** hard/soft: the total. pair: the card value (2–11, 11 = aces). */
  value: number;
  up: Rank;
}

export const UPCARDS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "A"];
const TENS: Rank[] = ["10", "J", "Q", "K"];
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)];
const r = (v: number): Rank => (v === 11 || v === 1 ? "A" : v === 10 ? pick(TENS) : (String(v) as Rank));

/** Two concrete cards that make the requested hand (never accidentally a pair or blackjack). */
export function cardsFor(kind: HandKind, value: number): [Rank, Rank] {
  if (kind === "pair") {
    if (value === 10) {
      const t = pick(TENS);
      return [t, t];
    }
    return [r(value), r(value)];
  }
  if (kind === "soft") return Math.random() < 0.5 ? ["A", r(value - 11)] : [r(value - 11), "A"];
  if (value === 20) {
    // Two tens are the only two-card hard 20. Different ranks (10,K) still pair by value, but tens are never split.
    const a = pick(TENS);
    return [a, pick(TENS.filter((t) => t !== a))];
  }
  const splits: [number, number][] = [];
  for (let a = 2; a <= 10; a++) {
    const b = value - a;
    if (b >= 2 && b <= 10 && a !== b && a <= b) splits.push([a, b]);
  }
  const [a, b] = pick(splits);
  return Math.random() < 0.5 ? [r(a), r(b)] : [r(b), r(a)];
}

export function spotLabel(s: Spot): string {
  const up = s.up;
  if (s.kind === "pair") {
    const n = s.value === 11 ? "A" : String(s.value);
    return `${n},${n} vs ${up}`;
  }
  return `${s.kind === "soft" ? "Soft" : "Hard"} ${s.value} vs ${up}`;
}

export function parseLabel(label: string): Spot | null {
  const m = label.match(/^(Hard|Soft) (\d+) vs (\w+)$/);
  if (m) return { kind: m[1] === "Soft" ? "soft" : "hard", value: Number(m[2]), up: m[3] as Rank };
  const p = label.match(/^(\w+),\1 vs (\w+)$/);
  if (p) return { kind: "pair", value: p[1] === "A" ? 11 : Number(p[1]), up: p[2] as Rank };
  return null;
}

export interface DrillSet {
  id: string;
  name: string;
  blurb: string;
  spots: () => Spot[];
}

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
const ups = (...xs: Rank[]) => xs;
const grid = (kind: HandKind, values: number[], upcards: Rank[]): Spot[] =>
  values.flatMap((value) => upcards.map((up) => ({ kind, value, up })));

export const DRILL_SETS: DrillSet[] = [
  { id: "soft", name: "Soft hands", blurb: "A,2 – A,9 vs every upcard", spots: () => grid("soft", range(13, 20), UPCARDS) },
  { id: "pairs", name: "Pair splitting", blurb: "Every pair vs every upcard", spots: () => grid("pair", range(2, 11), UPCARDS) },
  { id: "stiff-strong", name: "Stiffs vs strong", blurb: "Hard 12–16 vs 7–A", spots: () => grid("hard", range(12, 16), ups("7", "8", "9", "10", "A")) },
  { id: "stiff-weak", name: "Stiffs vs weak", blurb: "Hard 12–16 vs 2–6", spots: () => grid("hard", range(12, 16), ups("2", "3", "4", "5", "6")) },
  { id: "doubles", name: "Doubling spots", blurb: "Hard 8–11 and soft 13–19 vs 2–6", spots: () => [...grid("hard", range(8, 11), UPCARDS), ...grid("soft", range(13, 19), ups("2", "3", "4", "5", "6"))] },
  { id: "surrender", name: "Surrender edges", blurb: "Hard 14–17 vs 9, 10, A", spots: () => grid("hard", range(14, 17), ups("9", "10", "A")) },
];

export interface DrillConfig {
  id: string;
  name: string;
  spots: Spot[];
}

export function nextRig(d: DrillConfig, last?: Spot): { rig: Rig; spot: Spot } {
  let spot = pick(d.spots);
  if (d.spots.length > 1 && last) for (let i = 0; i < 5 && spot === last; i++) spot = pick(d.spots);
  const up = spot.up === "10" ? pick(TENS) : spot.up;
  return { rig: { player: cardsFor(spot.kind, spot.value), dealerUp: up }, spot };
}
