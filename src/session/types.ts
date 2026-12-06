import type { Appearance } from "@/theme/appearance";
import type { Rank } from "@/engine/cards";
import type { PlayerAction } from "@/engine/game";
import type { SpotType } from "@/strategy/advisor";

export type CoachMode = "silent" | "hint" | "live" | "guided";

export const COACH_MODES: { id: CoachMode; name: string; blurb: string }[] = [
  { id: "silent", name: "Silent", blurb: "Real-play pressure. Mistakes are reviewed after the hand." },
  { id: "hint", name: "Hint", blurb: "Ask for help with ? only when you want it." },
  { id: "live", name: "Live", blurb: "Stops a wrong play before it commits so you can change your mind." },
  { id: "guided", name: "Guided", blurb: "Highlights the correct button every decision. Best for learning." },
];

export interface DecisionRecord {
  id: string;
  ts: number;
  roundId: number;
  label: string;
  spot: SpotType;
  cards: Rank[];
  up: Rank;
  chosen: PlayerAction | "insurance" | "no-insurance";
  recommended: PlayerAction | "insurance" | "no-insurance";
  correct: boolean;
  /** EV given up vs the best play, in units of the original bet. */
  evLoss: number;
  why: string;
  trueCount: number;
  /** Drill rounds are tagged so analytics can separate them from real play. */
  drill: boolean;
}

export interface RoundRecord {
  roundId: number;
  ts: number;
  bet: number;
  net: number;
  bankrollAfter: number;
  drill: boolean;
}

export interface SessionData {
  decisions: DecisionRecord[];
  rounds: RoundRecord[];
  updatedAt: number;
  /** When stats were last cleared. Merges drop anything recorded before it, so a clear reaches every synced device. */
  clearedAt?: number;
  /** Synced alongside stats for signed-in players; the newer choice wins. */
  appearance?: Appearance;
}

export const EMPTY_SESSION: SessionData = { decisions: [], rounds: [], updatedAt: 0 };
