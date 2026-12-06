import { RANKS } from "@/engine/cards";
import { SPOT_LABELS, type SpotType } from "@/strategy/advisor";
import { parseAppearance } from "@/theme/appearance";
import type { DecisionRecord, RoundRecord, SessionData } from "./types";

export interface SpotStat {
  spot: SpotType;
  name: string;
  total: number;
  correct: number;
  accuracy: number;
  evLoss: number;
}

export interface Leak {
  label: string;
  misses: number;
  seen: number;
  evLoss: number;
  /** The play you most often made instead. */
  usual: string;
  correctPlay: string;
  sample: DecisionRecord;
}

export interface Stats {
  decisions: number;
  correct: number;
  accuracy: number;
  evLoss: number;
  bySpot: SpotStat[];
  leaks: Leak[];
  streak: number;
  bestStreak: number;
  rounds: number;
  net: number;
  /** Accuracy on decisions made right after a losing round vs. after a winning/push round. */
  tilt: { afterLoss: number | null; afterWin: number | null; afterLossN: number; afterWinN: number; lossStreak: number };
  bankrollCurve: number[];
}

const pct = (a: number, b: number) => (b === 0 ? 0 : a / b);

export function computeStats(data: SessionData, opts: { includeDrills?: boolean } = {}): Stats {
  const ds = data.decisions.filter((d) => opts.includeDrills !== false || !d.drill);
  const rounds = data.rounds.filter((r) => opts.includeDrills !== false || !r.drill);

  const bySpotMap = new Map<SpotType, SpotStat>();
  for (const d of ds) {
    const s = bySpotMap.get(d.spot) ?? { spot: d.spot, name: SPOT_LABELS[d.spot], total: 0, correct: 0, accuracy: 0, evLoss: 0 };
    s.total++;
    if (d.correct) s.correct++;
    s.evLoss += d.evLoss;
    bySpotMap.set(d.spot, s);
  }
  const bySpot = [...bySpotMap.values()].map((s) => ({ ...s, accuracy: pct(s.correct, s.total) })).sort((a, b) => b.evLoss - a.evLoss);

  const leakMap = new Map<string, { seen: number; misses: DecisionRecord[] }>();
  for (const d of ds) {
    const l = leakMap.get(d.label) ?? { seen: 0, misses: [] };
    l.seen++;
    if (!d.correct) l.misses.push(d);
    leakMap.set(d.label, l);
  }
  const leaks: Leak[] = [...leakMap.entries()]
    .filter(([, l]) => l.misses.length > 0)
    .map(([label, l]) => {
      const counts = new Map<string, number>();
      for (const m of l.misses) counts.set(m.chosen, (counts.get(m.chosen) ?? 0) + 1);
      const usual = [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
      const last = l.misses[l.misses.length - 1];
      return {
        label,
        misses: l.misses.length,
        seen: l.seen,
        evLoss: l.misses.reduce((s, m) => s + m.evLoss, 0),
        usual,
        correctPlay: last.recommended,
        sample: last,
      };
    })
    .sort((a, b) => b.evLoss - a.evLoss || b.misses - a.misses);

  let streak = 0;
  let bestStreak = 0;
  let run = 0;
  for (const d of ds) {
    run = d.correct ? run + 1 : 0;
    bestStreak = Math.max(bestStreak, run);
  }
  streak = run;

  // Tilt: does decision quality drop right after a losing hand?
  const roundNet = new Map(rounds.map((r) => [r.roundId, r.net]));
  const sortedRounds = [...rounds].sort((a, b) => a.roundId - b.roundId);
  const prevNet = new Map<number, number>();
  for (let i = 1; i < sortedRounds.length; i++) prevNet.set(sortedRounds[i].roundId, sortedRounds[i - 1].net);
  let lossC = 0, lossN = 0, winC = 0, winN = 0;
  for (const d of ds) {
    const p = prevNet.get(d.roundId);
    if (p === undefined || !roundNet.has(d.roundId)) continue;
    if (p < 0) { lossN++; if (d.correct) lossC++; } else { winN++; if (d.correct) winC++; }
  }
  let lossStreak = 0;
  for (let i = sortedRounds.length - 1; i >= 0 && sortedRounds[i].net < 0; i--) lossStreak++;

  const correct = ds.filter((d) => d.correct).length;
  return {
    decisions: ds.length,
    correct,
    accuracy: pct(correct, ds.length),
    evLoss: ds.reduce((s, d) => s + d.evLoss, 0),
    bySpot,
    leaks,
    streak,
    bestStreak,
    rounds: rounds.length,
    net: rounds.reduce((s, r) => s + r.net, 0),
    tilt: {
      afterLoss: lossN ? lossC / lossN : null,
      afterWin: winN ? winC / winN : null,
      afterLossN: lossN,
      afterWinN: winN,
      lossStreak,
    },
    bankrollCurve: sortedRounds.filter((r) => !r.drill).map((r) => r.bankrollAfter),
  };
}

/** Accuracy for a specific chart cell (label like "Soft 18 vs 9"), or null if never seen. */
export function cellAccuracy(data: SessionData): Map<string, { seen: number; correct: number }> {
  const m = new Map<string, { seen: number; correct: number }>();
  for (const d of data.decisions) {
    const c = m.get(d.label) ?? { seen: 0, correct: 0 };
    c.seen++;
    if (d.correct) c.correct++;
    m.set(d.label, c);
  }
  return m;
}

/** Unions two copies of a session, minus anything recorded before the latest Clear stats on either side. */
export function mergeSessions(a: SessionData, b: SessionData): SessionData {
  const clearedAt = Math.max(a.clearedAt ?? 0, b.clearedAt ?? 0);
  const ds = new Map<string, DecisionRecord>();
  for (const d of [...a.decisions, ...b.decisions]) if (d.ts > clearedAt) ds.set(d.id, d);
  const rs = new Map<string, RoundRecord>();
  for (const r of [...a.rounds, ...b.rounds]) if (r.ts > clearedAt) rs.set(`${r.ts}-${r.roundId}`, r);
  return {
    decisions: [...ds.values()].sort((x, y) => x.ts - y.ts).slice(-5000),
    rounds: [...rs.values()].sort((x, y) => x.ts - y.ts).slice(-5000),
    updatedAt: Math.max(a.updatedAt, b.updatedAt),
    clearedAt: clearedAt || undefined,
    appearance: newer(a.appearance, b.appearance),
  };
}

const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isRank = (x: unknown) => (RANKS as readonly unknown[]).includes(x);
const CHOICES: Record<DecisionRecord["chosen"], true> = { hit: true, stand: true, double: true, split: true, surrender: true, insurance: true, "no-insurance": true };
const isChoice = (x: unknown) => typeof x === "string" && Object.hasOwn(CHOICES, x);

function isDecision(x: unknown): x is DecisionRecord {
  const d = x as Record<keyof DecisionRecord, unknown> | null;
  return (
    !!d &&
    typeof d.id === "string" &&
    num(d.ts) &&
    num(d.roundId) &&
    typeof d.label === "string" &&
    typeof d.spot === "string" &&
    Object.hasOwn(SPOT_LABELS, d.spot) &&
    Array.isArray(d.cards) &&
    d.cards.every(isRank) &&
    isRank(d.up) &&
    isChoice(d.chosen) &&
    isChoice(d.recommended) &&
    typeof d.correct === "boolean" &&
    num(d.evLoss) &&
    typeof d.why === "string" &&
    num(d.trueCount) &&
    typeof d.drill === "boolean"
  );
}

function isRound(x: unknown): x is RoundRecord {
  const r = x as Record<keyof RoundRecord, unknown> | null;
  return !!r && num(r.roundId) && num(r.ts) && num(r.bet) && num(r.net) && num(r.bankrollAfter) && typeof r.drill === "boolean";
}

/** Parses a session from outside (a sync request): null if the shape is wrong, and malformed records are dropped. */
export function parseSession(x: unknown): SessionData | null {
  const s = x as Record<keyof SessionData, unknown> | null;
  if (!s || !Array.isArray(s.decisions) || !Array.isArray(s.rounds) || !num(s.updatedAt)) return null;
  if (s.clearedAt !== undefined && !num(s.clearedAt)) return null;
  return {
    decisions: s.decisions.filter(isDecision),
    rounds: s.rounds.filter(isRound),
    updatedAt: s.updatedAt,
    clearedAt: s.clearedAt,
    appearance: parseAppearance(s.appearance) ?? undefined,
  };
}

function newer<T extends { updatedAt: number }>(a?: T, b?: T): T | undefined {
  if (!a) return b;
  if (!b) return a;
  return b.updatedAt > a.updatedAt ? b : a;
}
