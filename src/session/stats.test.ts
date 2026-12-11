import { describe, expect, it } from "vitest";
import { computeStats, mergeSessions, parseSession } from "./stats";
import { initTable, tableReducer } from "./table-store";
import type { DecisionRecord, RoundRecord, SessionData } from "./types";

const decision = (over: Partial<DecisionRecord> = {}): DecisionRecord => ({
  id: "1-0-abcde",
  ts: 1000,
  roundId: 1,
  label: "Hard 16 vs 10",
  spot: "hard-stiff",
  cards: ["10", "6"],
  up: "10",
  chosen: "stand",
  recommended: "hit",
  correct: false,
  evLoss: 0.04,
  why: "Sixteen loses more often standing than hitting against a ten.",
  trueCount: 0,
  drill: false,
  ...over,
});

const round = (over: Partial<RoundRecord> = {}): RoundRecord => ({ roundId: 1, ts: 1000, bet: 10, net: -10, bankrollAfter: 990, drill: false, ...over });

describe("parseSession", () => {
  it("rejects a body that isn't a session", () => {
    for (const body of [null, 42, "x", [], { decisions: [], rounds: [] }, { decisions: {}, rounds: [], updatedAt: 1 }, { decisions: [], rounds: [], updatedAt: "1" }]) {
      expect(parseSession(body)).toBeNull();
    }
    expect(parseSession({ decisions: [], rounds: [], updatedAt: 1, clearedAt: "1" })).toBeNull();
  });

  it("keeps the time stats were last cleared", () => {
    expect(parseSession({ decisions: [], rounds: [], updatedAt: 3000, clearedAt: 3000 })).toEqual({ decisions: [], rounds: [], updatedAt: 3000, clearedAt: 3000 });
  });

  it("keeps well-formed records", () => {
    const body = { decisions: [decision(), decision({ id: "ins", chosen: "no-insurance", recommended: "no-insurance", correct: true })], rounds: [round()], updatedAt: 5 };
    expect(parseSession(JSON.parse(JSON.stringify(body)))).toEqual(body);
  });

  it("drops malformed decisions and rounds", () => {
    const good = decision();
    const bad: unknown[] = [
      null,
      "decision",
      { ...good, id: 7 },
      { ...good, ts: "1000" },
      { ...good, evLoss: "0.04" },
      { ...good, evLoss: null },
      { ...good, correct: "false" },
      { ...good, spot: "toString" },
      { ...good, cards: "10,6" },
      { ...good, cards: ["10", "1"] },
      { ...good, up: "T" },
      { ...good, chosen: "fold" },
      { ...good, drill: undefined },
    ];
    const badRounds: unknown[] = [{ ...round(), net: "-10" }, { ...round(), bankrollAfter: undefined }, 3];
    const parsed = parseSession({ decisions: [...bad, good], rounds: [...badRounds, round()], updatedAt: 5 });
    expect(parsed).toEqual({ decisions: [good], rounds: [round()], updatedAt: 5 });
  });
});

describe("mergeSessions after Clear stats", () => {
  const history: SessionData = { decisions: [decision({ id: "a", ts: 1000 }), decision({ id: "b", ts: 2000 })], rounds: [round({ ts: 2000 })], updatedAt: 2000 };
  const cleared: SessionData = { decisions: [], rounds: [], updatedAt: 3000, clearedAt: 3000 };

  it("drops everything recorded before the reset, whichever side it comes from", () => {
    expect(mergeSessions(history, cleared)).toMatchObject({ decisions: [], rounds: [], clearedAt: 3000 });
    expect(mergeSessions(cleared, history)).toMatchObject({ decisions: [], rounds: [], clearedAt: 3000 });
  });

  it("keeps what was played after the reset", () => {
    const after = { ...cleared, decisions: [decision({ id: "c", ts: 4000 })], rounds: [round({ ts: 4000 })], updatedAt: 4000 };
    expect(mergeSessions(history, after)).toMatchObject({ decisions: [decision({ id: "c", ts: 4000 })], rounds: [round({ ts: 4000 })] });
  });

  it("stays cleared when a device that missed the reset syncs its old history", () => {
    const server = mergeSessions(history, cleared);
    expect(mergeSessions(server, history)).toMatchObject({ decisions: [], rounds: [], clearedAt: 3000 });
  });

  it("is what a signed-in player's Clear stats leaves for the next sync", () => {
    const table = tableReducer({ ...initTable(1), session: history }, { type: "resetSession", synced: true });
    expect(mergeSessions(table.session, history)).toMatchObject({ decisions: [], rounds: [] });
  });

  it("leaves the account's history alone when a guest clears this device", () => {
    const table = tableReducer({ ...initTable(1), session: history }, { type: "resetSession", synced: false });
    expect(table.session).toMatchObject({ decisions: [], rounds: [] });
    expect(mergeSessions(table.session, history)).toMatchObject({ decisions: history.decisions, rounds: history.rounds });
  });
});

describe("computeStats", () => {
  it("tracks streaks and accuracy right after a losing or winning round", () => {
    const data: SessionData = {
      updatedAt: 1,
      rounds: [round({ roundId: 1, net: -10 }), round({ roundId: 2, net: 10 }), round({ roundId: 3, net: -10 }), round({ roundId: 4, net: -5 })],
      decisions: [
        decision({ id: "a", roundId: 1, correct: true }),
        decision({ id: "b", roundId: 2, correct: false }),
        decision({ id: "c", roundId: 3, correct: true }),
        decision({ id: "d", roundId: 4, correct: true }),
        decision({ id: "e", roundId: 4, correct: true }),
      ],
    };
    const s = computeStats(data);
    expect(s.streak).toBe(3);
    expect(s.bestStreak).toBe(3);
    // Round 1 has no previous round. Rounds 2 and 4 follow losses; round 3 follows a win.
    expect(s.tilt).toEqual({ afterLoss: 2 / 3, afterWin: 1, afterLossN: 3, afterWinN: 1, lossStreak: 2 });
  });
});
