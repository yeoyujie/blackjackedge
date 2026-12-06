/**
 * The table store: wraps the pure game reducer with coaching, grading, drills and session tracking.
 * Still a pure reducer — side effects (persistence, sync) live in the React provider.
 */
import type { Rank } from "@/engine/cards";
import { createGame, gameReducer, legalActions, roundNet, type GameState, type PlayerAction, type Rig } from "@/engine/game";
import { DEFAULT_RULES, rulesLabel, type Rules } from "@/engine/rules";
import { trueCount } from "@/engine/shoe";
import { bestPlay, type Advice, type Situation } from "@/strategy/advisor";
import { evForActions, evLoss, type ActionEVs } from "@/strategy/ev";
import { DEFAULT_APPEARANCE, type Appearance } from "@/theme/appearance";
import { nextRig, type DrillConfig, type Spot } from "./drills";
import { EMPTY_SESSION, type CoachMode, type DecisionRecord, type SessionData } from "./types";

export type DealSpeed = "slow" | "normal" | "fast" | "instant";

export interface Settings {
  rules: Rules;
  coach: CoachMode;
  showTotals: boolean;
  showCount: boolean;
  dealSpeed: DealSpeed;
  startingBankroll: number;
  appearance: Appearance;
  /** Kept on this device only: you may want sound at your desk and not on your phone. */
  sound: SoundSettings;
}

export interface SoundSettings {
  muted: boolean;
  /** 0 to 1. */
  volume: number;
}

export const DEFAULT_SETTINGS: Settings = {
  rules: DEFAULT_RULES,
  coach: "live",
  showTotals: true,
  showCount: false,
  dealSpeed: "normal",
  startingBankroll: 1000,
  appearance: DEFAULT_APPEARANCE,
  sound: { muted: false, volume: 0.7 },
};

export interface Feedback {
  key: number;
  correct: boolean;
  chosen: PlayerAction | "insurance" | "no-insurance";
  recommended: PlayerAction | "insurance" | "no-insurance";
  advice: Pick<Advice, "label" | "why" | "fallback">;
  evLoss: number;
}

export interface Warning {
  action: PlayerAction;
  advice: Advice;
  evs: ActionEVs;
}

export interface TableState {
  game: GameState;
  settings: Settings;
  session: SessionData;
  /** Unique per round across reloads (used to join decisions ↔ rounds). */
  roundKey: number;
  roundDecisions: DecisionRecord[];
  warning: Warning | null;
  /** Decision point keys already graded (Live coach records the first attempt only). */
  graded: string[];
  feedback: Feedback | null;
  drill: (DrillConfig & { last?: Spot }) | null;
  bet: number;
  hintVisible: boolean;
  /** False until settings/stats have been loaded from storage. */
  hydrated: boolean;
}

export type TableAction =
  | { type: "deal" }
  | { type: "dealRig"; rig: Rig }
  | { type: "act"; action: PlayerAction; force?: boolean }
  | { type: "insurance"; take: boolean }
  | { type: "dismissWarning" }
  | { type: "toggleHint"; show?: boolean }
  | { type: "setBet"; bet: number }
  | { type: "settings"; patch: Partial<Settings> }
  | { type: "startDrill"; drill: DrillConfig }
  | { type: "stopDrill" }
  | { type: "resetBankroll" }
  /** `synced` also clears the signed-in account's copy; a guest's clear stays on this device. */
  | { type: "resetSession"; synced: boolean }
  | { type: "shuffle" }
  | { type: "hydrate"; settings: Settings; session: SessionData; bankroll: number; seed: number }
  | { type: "replaceSession"; session: SessionData }
  | { type: "appearance"; patch: Partial<Appearance> };

export function initTable(seed: number): TableState {
  return {
    game: createGame({ rules: DEFAULT_SETTINGS.rules, bankroll: DEFAULT_SETTINGS.startingBankroll, seed }),
    settings: DEFAULT_SETTINGS,
    session: EMPTY_SESSION,
    roundKey: 0,
    roundDecisions: [],
    warning: null,
    graded: [],
    feedback: null,
    drill: null,
    bet: 10,
    hintVisible: false,
    hydrated: false,
  };
}

/** Current decision situation, or null when the player has nothing to decide. */
export function currentSituation(g: GameState): Situation | null {
  if (g.phase !== "player") return null;
  const h = g.hands[g.active];
  if (!h || h.done) return null;
  const legal = legalActions(g);
  return {
    cards: h.cards.map((c) => c.rank),
    dealerUp: g.dealer[0].rank,
    rules: g.rules,
    canDouble: legal.has("double"),
    canSplit: legal.has("split"),
    canSurrender: legal.has("surrender"),
  };
}

export function adviceFor(g: GameState): { advice: Advice; evs: ActionEVs } | null {
  const s = currentSituation(g);
  if (!s) return null;
  return { advice: bestPlay(s), evs: evForActions(s) };
}

const decisionKey = (s: TableState) => {
  const g = s.game;
  const h = g.hands[g.active];
  return `${s.roundKey}:${g.active}:${h?.cards.length ?? 0}:${g.hands.length}`;
};

let feedbackKey = 0;

function startRound(s: TableState, rig?: Rig): TableState {
  let drill = s.drill;
  let r = rig;
  if (!r && drill) {
    const n = nextRig(drill, drill.last);
    r = n.rig;
    drill = { ...drill, last: n.spot };
  }
  let base = s.game;
  if (base.rules !== s.settings.rules)
    base = gameReducer(base, { type: "setRules", rules: s.settings.rules, seed: Math.floor(Math.random() * 2 ** 31) });
  const bet = Math.min(s.bet, base.bankroll);
  const game = gameReducer(base, { type: "deal", bet, rig: r });
  if (game === base) return s;
  const next: TableState = {
    ...s,
    game,
    drill,
    roundKey: Date.now(),
    roundDecisions: [],
    warning: null,
    graded: [],
    feedback: null,
    hintVisible: false,
  };
  return afterGame(s, next);
}

/** Records the finished round once the game settles. */
function afterGame(prev: TableState, next: TableState): TableState {
  if (next.game.phase === "settled" && (prev.game.phase !== "settled" || prev.game.roundId !== next.game.roundId)) {
    const g = next.game;
    return {
      ...next,
      session: {
        ...next.session,
        rounds: [
          ...next.session.rounds,
          { roundId: next.roundKey, ts: Date.now(), bet: g.lastBet, net: roundNet(g), bankrollAfter: g.bankroll, drill: !!next.drill },
        ].slice(-5000),
        updatedAt: Date.now(),
      },
    };
  }
  return next;
}

/** Adds a graded decision to the round and the session. */
function record(
  s: TableState,
  d: Omit<DecisionRecord, "id" | "ts" | "roundId" | "trueCount" | "drill">,
): Pick<TableState, "session" | "roundDecisions"> {
  const rec: DecisionRecord = {
    ...d,
    id: `${s.roundKey}-${s.roundDecisions.length}-${Math.random().toString(36).slice(2, 7)}`,
    ts: Date.now(),
    roundId: s.roundKey,
    trueCount: Math.round(trueCount(s.game.shoe) * 10) / 10,
    drill: !!s.drill,
  };
  return {
    roundDecisions: [...s.roundDecisions, rec],
    session: { ...s.session, decisions: [...s.session.decisions, rec].slice(-5000), updatedAt: Date.now() },
  };
}

function act(s: TableState, action: PlayerAction, force = false): TableState {
  const situ = currentSituation(s.game);
  if (!situ) return s;
  if (!legalActions(s.game).has(action)) return s;

  const advice = bestPlay(situ);
  const evs = evForActions(situ);
  const correct = action === advice.action;
  const key = decisionKey(s);
  const alreadyGraded = s.graded.includes(key);

  let { session, roundDecisions, graded } = s;
  if (!alreadyGraded) {
    ({ session, roundDecisions } = record(s, {
      label: advice.label,
      spot: advice.spot,
      cards: situ.cards as Rank[],
      up: situ.dealerUp,
      chosen: action,
      recommended: advice.action,
      correct,
      evLoss: evLoss(evs, action, advice.action),
      why: advice.why,
    }));
    graded = [...graded, key];
  }

  // Live coach: stop the wrong play before it commits (it still counts as a miss).
  if (!correct && !force && s.settings.coach === "live") {
    return { ...s, session, roundDecisions, graded, warning: { action, advice, evs } };
  }

  const game = gameReducer(s.game, { type: action });
  const feedback: Feedback = {
    key: ++feedbackKey,
    correct,
    chosen: action,
    recommended: advice.action,
    advice: { label: advice.label, why: advice.why, fallback: advice.fallback },
    evLoss: evLoss(evs, action, advice.action),
  };
  return afterGame(s, { ...s, game, session, roundDecisions, graded, warning: null, feedback, hintVisible: false });
}

export function tableReducer(s: TableState, a: TableAction): TableState {
  switch (a.type) {
    case "hydrate": {
      const game = createGame({ rules: a.settings.rules, bankroll: a.bankroll, seed: a.seed });
      return { ...s, settings: a.settings, session: a.session, game, bet: Math.min(s.bet, a.bankroll) || 10, hydrated: true };
    }
    case "replaceSession":
      return { ...s, session: a.session };
    case "appearance":
      return { ...s, settings: { ...s.settings, appearance: { ...s.settings.appearance, ...a.patch, updatedAt: Date.now() } } };
    case "deal":
      return startRound(s);
    case "dealRig":
      return startRound({ ...s, drill: null }, a.rig);
    case "act":
      return act(s, a.action, a.force);
    case "insurance": {
      if (s.game.phase !== "insurance") return s;
      const game = gameReducer(s.game, { type: "insurance", take: a.take });
      // The game refuses an insurance bet the bankroll can't cover.
      if (game === s.game) return s;
      // Basic strategy never takes insurance (counters take it at TC ≥ +3).
      const feedback: Feedback = {
        key: ++feedbackKey,
        correct: !a.take,
        chosen: a.take ? "insurance" : "no-insurance",
        recommended: "no-insurance",
        advice: {
          label: "Insurance",
          why: "Insurance pays 2:1 but only 4 of 13 ranks are tens, so it costs about 7.7% for a basic-strategy player.",
        },
        evLoss: a.take ? 0.04 : 0,
      };
      const decision = record(s, {
        label: feedback.advice.label,
        spot: "insurance",
        cards: s.game.hands[0].cards.map((c) => c.rank),
        up: s.game.dealer[0].rank,
        chosen: feedback.chosen,
        recommended: feedback.recommended,
        correct: feedback.correct,
        evLoss: feedback.evLoss,
        why: feedback.advice.why,
      });
      return afterGame(s, { ...s, ...decision, game, feedback });
    }
    case "dismissWarning":
      return { ...s, warning: null };
    case "toggleHint":
      return { ...s, hintVisible: a.show ?? !s.hintVisible };
    case "setBet":
      return { ...s, bet: Math.max(0, Math.min(Math.round(a.bet), Math.floor(s.game.bankroll))) };
    case "settings": {
      const settings = { ...s.settings, ...a.patch };
      let game = s.game;
      if (a.patch.rules && (game.phase === "betting" || game.phase === "settled")) {
        game = gameReducer(game, { type: "setRules", rules: settings.rules, seed: Math.floor(Math.random() * 2 ** 31) });
      }
      // Mid-hand rule changes are applied when the next round is dealt (see startRound).
      return { ...s, settings, game };
    }
    case "startDrill":
      return { ...s, drill: a.drill };
    case "stopDrill":
      return { ...s, drill: null };
    case "resetBankroll":
      if (s.game.phase === "player" || s.game.phase === "insurance") return s;
      return { ...s, game: gameReducer(s.game, { type: "setBankroll", bankroll: s.settings.startingBankroll }) };
    case "resetSession": {
      const now = Date.now();
      return { ...s, session: { ...EMPTY_SESSION, updatedAt: now, clearedAt: a.synced ? now : undefined }, roundDecisions: [] };
    }
    case "shuffle":
      if (s.game.phase === "player" || s.game.phase === "insurance") return s;
      return { ...s, game: gameReducer(s.game, { type: "shuffle", seed: Math.floor(Math.random() * 2 ** 31) }) };
  }
}

export { rulesLabel };
