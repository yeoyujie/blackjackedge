/**
 * Hi-Lo index plays (Illustrious 18 + Fab 4, multi-deck S17 indices).
 * Shown only as a *training note* when the count overlay is on. Grading always uses basic strategy.
 */
import { cardValue, type Rank } from "@/engine/cards";
import type { PlayerAction } from "@/engine/game";
import { totalOfRanks } from "@/engine/hand";
import { DEFAULT_RULES, type Rules } from "@/engine/rules";
import { chartCode } from "./advisor";

interface Index {
  total: number;
  up: number;
  pair?: boolean;
  action: PlayerAction;
  /** Deviate when TC >= index (dir "up") or TC <= index (dir "down"). */
  index: number;
  dir: "up" | "down";
  /** Applies only where basic strategy surrenders; every other index applies only where it doesn't. */
  basicSurrenders?: boolean;
}

const INDICES: Index[] = [
  { total: 16, up: 10, action: "stand", index: 0, dir: "up" },
  { total: 15, up: 10, action: "stand", index: 4, dir: "up" },
  { total: 20, up: 5, pair: true, action: "split", index: 5, dir: "up" },
  { total: 20, up: 6, pair: true, action: "split", index: 4, dir: "up" },
  { total: 10, up: 10, action: "double", index: 4, dir: "up" },
  { total: 12, up: 3, action: "stand", index: 2, dir: "up" },
  { total: 12, up: 2, action: "stand", index: 3, dir: "up" },
  { total: 11, up: 11, action: "double", index: 1, dir: "up" },
  { total: 9, up: 2, action: "double", index: 1, dir: "up" },
  { total: 10, up: 11, action: "double", index: 4, dir: "up" },
  { total: 9, up: 7, action: "double", index: 3, dir: "up" },
  { total: 16, up: 9, action: "stand", index: 5, dir: "up" },
  { total: 13, up: 2, action: "hit", index: -1, dir: "down" },
  { total: 12, up: 4, action: "hit", index: 0, dir: "down" },
  { total: 12, up: 5, action: "hit", index: -2, dir: "down" },
  { total: 12, up: 6, action: "hit", index: -1, dir: "down" },
  { total: 13, up: 3, action: "hit", index: -2, dir: "down" },
  // Fab 4 surrenders
  { total: 14, up: 10, action: "surrender", index: 3, dir: "up" },
  { total: 15, up: 9, action: "surrender", index: 2, dir: "up" },
  { total: 15, up: 11, action: "surrender", index: 1, dir: "up" },
  // Fab 4 surrenders 15 vs 10 at TC >= 0. Basic strategy already surrenders it, so the departure is hitting below 0.
  { total: 15, up: 10, action: "hit", index: 0, dir: "down", basicSurrenders: true },
];

export interface DeviationNote {
  action: PlayerAction;
  text: string;
  active: boolean;
}

export function deviationFor(cards: readonly Rank[], up: Rank, tc: number, canSurrender: boolean, rules: Rules = DEFAULT_RULES): DeviationNote | null {
  const { total, soft } = totalOfRanks(cards);
  if (soft) return null;
  const pair = cards.length === 2 && cardValue(cards[0]) === cardValue(cards[1]);
  const { code, spot } = chartCode({ cards, dealerUp: up, rules, canDouble: false, canSplit: pair, canSurrender });
  // A pair that basic strategy splits is never played as its total, so hard-total indices don't apply to it.
  const splits = spot === "pair";
  const surrenders = canSurrender && !splits && code.startsWith("R");
  const u = cardValue(up);
  const idx = INDICES.find(
    (i) =>
      i.total === total &&
      i.up === u &&
      (i.pair ? pair : !splits) &&
      !!i.basicSurrenders === surrenders &&
      (i.action !== "surrender" || canSurrender),
  );
  if (!idx) return null;
  const active = idx.dir === "up" ? tc >= idx.index : tc <= idx.index;
  const sign = idx.index > 0 ? `+${idx.index}` : String(idx.index);
  const verb = idx.action === "split" ? "split" : idx.action;
  const text = `Counter's index play: ${verb} at true count ${idx.dir === "up" ? "≥" : "≤"} ${sign}. Current TC ${tc >= 0 ? "+" : ""}${tc.toFixed(1)}: ${active ? "the deviation applies" : "stick with basic strategy"}.`;
  return { action: idx.action, text, active };
}

/** Insurance becomes +EV at Hi-Lo true count ≥ +3. */
export function insuranceNote(tc: number): string {
  return tc >= 3
    ? `True count ${tc.toFixed(1)}: the shoe is ten-rich, and insurance becomes +EV at +3.`
    : `Insurance is a side bet that the hole card is a 10. It pays 2:1, but tens are only 4 of 13 ranks, so it loses ~7.7% for basic-strategy players. Counters take it at TC ≥ +3.`;
}
