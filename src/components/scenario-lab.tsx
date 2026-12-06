"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { cardValue, RANKS, type Rank } from "@/engine/cards";
import type { PlayerAction } from "@/engine/game";
import { totalOfRanks } from "@/engine/hand";
import { rulesLabel } from "@/engine/rules";
import { bestPlay, type ChartCode } from "@/strategy/advisor";
import { deviationFor } from "@/strategy/deviations";
import { evForActions } from "@/strategy/ev";
import { simulateSpot, type SimResult } from "@/strategy/simulate";
import { UPCARDS, type Spot } from "@/session/drills";
import { EVTable } from "./ev-table";
import { PlayingCard } from "./playing-card";
import { useTable } from "./table-provider";
import { ACTION_NAMES, cx, radioArrows, Segmented, Toggle } from "./ui";

const CODE_TEXT: Record<ChartCode, string> = {
  H: "Hit",
  S: "Stand",
  Dh: "Double if allowed, otherwise hit",
  Ds: "Double if allowed, otherwise stand",
  P: "Split",
  Rh: "Surrender if allowed, otherwise hit",
  Rs: "Surrender if allowed, otherwise stand",
  Rp: "Surrender if allowed, otherwise split",
};

/** Canonical example cards for a hand type (used by the quick picker). */
export function exampleCards(kind: Spot["kind"], v: number): Rank[] {
  const R = (n: number): Rank => (n === 11 || n === 1 ? "A" : String(n) as Rank);
  if (kind === "pair") return v === 10 ? ["10", "10"] : [R(v), R(v)];
  if (kind === "soft") return ["A", R(v - 11)];
  const LOW: Record<number, Rank[]> = { 5: ["3", "2"], 6: ["4", "2"], 7: ["5", "2"], 8: ["5", "3"], 9: ["6", "3"], 10: ["6", "4"], 11: ["7", "4"] };
  if (v <= 11) return LOW[v];
  if (v === 20) return ["10", "K"];
  return ["10", R(v - 10)];
}

const norm = (s: string): Rank | null => {
  const t = s.toUpperCase();
  if (t === "T") return "10";
  if (t === "1" || t === "11") return "A";
  return (RANKS as readonly string[]).includes(t) ? (t as Rank) : null;
};

/** Forgiving spot parser: "A7 v 9", "a,7 vs 9", "soft 18 vs 9", "16 v 10", "88 vs a", "pair 8 v A". */
export function parseSpot(input: string): { cards: Rank[]; up: Rank } | string {
  const s = input.trim().toLowerCase().replace(/\s+/g, " ");
  const m = s.match(/^(.*?)\s*(?:vs\.?|v|against|@|\/)\s*([0-9]{1,2}|[atjqk])$/);
  if (!m) return "Try something like “A7 v 9”, “16 vs 10” or “88 v A”.";
  const up = norm(m[2]);
  if (!up) return `“${m[2]}” isn't a dealer card. Use 2–10 or A.`;
  const left = m[1].trim();

  const typed = left.match(/^(hard|soft|pair|pairs)\s*(\d+|a|t)$/);
  if (typed) {
    const v = typed[2] === "a" ? 11 : typed[2] === "t" ? 10 : Number(typed[2]);
    if (typed[1] === "soft") return v >= 13 && v <= 21 ? { cards: exampleCards("soft", v), up } : "Soft totals run from 13 (A,2) to 21.";
    if (typed[1].startsWith("pair")) return v >= 2 && v <= 11 ? { cards: exampleCards("pair", v), up } : "Pairs run from 2,2 to A,A.";
    return v >= 5 && v <= 20 ? { cards: exampleCards("hard", v), up } : "Hard totals run from 5 to 20.";
  }
  // A bare number is a hard total ("16 v 10"); repeated digits like "88" fall through as a pair.
  if (/^\d{1,2}$/.test(left) && Number(left) >= 5 && Number(left) <= 20)
    return { cards: exampleCards("hard", Number(left)), up };

  const tokens = left.includes(",") || left.includes(" ") ? left.split(/[ ,+]+/).filter(Boolean) : left.replace(/10/g, "t").split("");
  const cards = tokens.map(norm);
  if (cards.some((c) => !c) || cards.length < 2) return "Couldn't read your cards. Use ranks like A, 2–10, T, J, Q, K.";
  const t = totalOfRanks(cards as Rank[]);
  if (t.total > 21) return "That hand is already bust.";
  return { cards: cards as Rank[], up };
}

/** Reads a shared /lab link with parseSpot's rules; anything it rejects (bad ranks, a bust hand) opens the default spot. */
export function spotFromQuery(cards: string | null, up: string | null): { cards: Rank[]; up: Rank } {
  const r = parseSpot(`${cards ?? ""} v ${up ?? ""}`);
  return typeof r === "string" ? { cards: ["A", "7"], up: "9" } : r;
}

const HARD = Array.from({ length: 16 }, (_, i) => i + 5);
const SOFT = Array.from({ length: 8 }, (_, i) => i + 13);
const PAIRS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

export function ScenarioLab() {
  const { state, dispatch } = useTable();
  const router = useRouter();
  const params = useSearchParams();
  const rules = state.settings.rules;

  const initial = useMemo(() => spotFromQuery(params.get("cards"), params.get("up")), [params]);

  const [cards, setCards] = useState<Rank[]>(initial.cards);
  const [up, setUp] = useState<Rank>(initial.up);
  const [mode, setMode] = useState<"type" | "cards">("type");
  const [afterSplit, setAfterSplit] = useState(false);
  const [text, setText] = useState("");
  const [parseError, setParseError] = useState<string | null>(null);
  const [tc, setTc] = useState(0);
  const [simState, setSimState] = useState<{ key: string; rows: SimResult[] } | null>(null);
  const [simming, setSimming] = useState(false);

  // A new link (e.g. from the chart) resets the picked spot — adjust state during render, not in an effect.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setCards(initial.cards);
    setUp(initial.up);
  }

  // Keep the URL shareable.
  useEffect(() => {
    const q = `?cards=${cards.join(",")}&up=${up}`;
    if (window.location.search !== q) window.history.replaceState(null, "", `/lab${q}`);
  }, [cards, up]);

  const spotKey = `${cards.join(",")}|${up}|${JSON.stringify(rules)}`;
  const sim = simState?.key === spotKey ? simState.rows : null;

  const two = cards.length === 2;
  const isPair = two && cardValue(cards[0]) === cardValue(cards[1]);
  const t = totalOfRanks(cards);
  const doubleOk =
    two &&
    (!afterSplit || rules.doubleAfterSplit) &&
    (rules.doubleOn === "any" || (!t.soft && t.total >= (rules.doubleOn === "9-11" ? 9 : 10) && t.total <= 11));
  const situation = {
    cards,
    dealerUp: up,
    rules,
    canDouble: doubleOk,
    canSplit: isPair && (!afterSplit || rules.maxHands > 2),
    canSurrender: two && !afterSplit && rules.surrender !== "none",
  };
  const advice = bestPlay(situation);
  const evs = evForActions(situation);
  const dev = deviationFor(cards, up, tc, situation.canSurrender, rules);
  const devAny = deviationFor(cards, up, 0, situation.canSurrender, rules);

  const selectedType: { kind: Spot["kind"]; v: number } | null = isPair
    ? { kind: "pair", v: cardValue(cards[0]) }
    : t.soft && t.total < 21
      ? { kind: "soft", v: t.total }
      : { kind: "hard", v: t.total };

  const pick = (kind: Spot["kind"], v: number) => setCards(exampleCards(kind, v));

  const submitText = (e: { preventDefault(): void }) => {
    e.preventDefault();
    const r = parseSpot(text);
    if (typeof r === "string") return setParseError(r);
    setParseError(null);
    setCards(r.cards);
    setUp(r.up);
    setText("");
  };

  const runSim = () => {
    setSimming(true);
    setTimeout(() => {
      const actions = (Object.keys(evs) as PlayerAction[]).filter((a) => a !== "surrender");
      const p: [Rank, Rank] = [cards[0], cards[1]];
      const out = actions.map((a, i) => simulateSpot(p, up, rules, a, 6000, 1000 + i));
      if (evs.surrender !== undefined) out.push({ action: "surrender", n: 1, win: 0, push: 0, lose: 1, ev: evs.surrender });
      setSimState({ key: spotKey, rows: out });
      setSimming(false);
    }, 16);
  };

  const playOut = () => {
    if (!two) return;
    dispatch({ type: "dealRig", rig: { player: [cards[0], cards[1]], dealerUp: up } });
    router.push("/");
  };
  const drill = (spots: Spot[], name: string) => {
    dispatch({ type: "startDrill", drill: { id: "lab", name, spots } });
    router.push("/");
  };
  const spotNow: Spot | null = two && selectedType ? { kind: selectedType.kind, value: selectedType.v, up } : null;
  const between = state.game.phase === "betting" || state.game.phase === "settled";

  return (
    <div className="mx-auto grid w-full max-w-[1200px] grid-cols-1 gap-6 p-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:p-6">
      <section aria-labelledby="lab-title">
        <h1 id="lab-title" className="font-display text-4xl">Scenario Lab</h1>
        <p className="mt-1 max-w-[52ch] text-muted">
          Pick any hand and dealer card instead of waiting for it to come up. You get the right play, the reason, and the numbers. Then play it out or drill it.
        </p>

        <form onSubmit={submitText} className="mt-5">
          <label htmlFor="spot" className="text-sm font-semibold">Type a spot</label>
          <div className="mt-1.5 flex gap-2">
            <input
              id="spot"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. A7 v 9, 16 vs 10, 88 v A, soft 18 v 2"
              autoComplete="off"
              className="min-w-0 flex-1 rounded-lg bg-surface px-3 py-2.5 text-fg ring-1 ring-fg/15 placeholder:text-muted/60 focus:ring-accent"
              aria-invalid={!!parseError}
              aria-describedby={parseError ? "spot-err" : undefined}
            />
            <button className="rounded-lg bg-primary px-4 font-bold text-on-primary">Look up</button>
          </div>
          {parseError ? <p id="spot-err" className="mt-1.5 text-sm text-bad">{parseError}</p> : null}
        </form>

        <div className="mt-6 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold">Your hand</h2>
          <Segmented size="sm" label="Hand input" value={mode} onChange={setMode} options={[{ value: "type", label: "Hand type" }, { value: "cards", label: "Exact cards" }]} />
        </div>

        {mode === "type" ? (
          <div className="mt-3 space-y-3">
            {(
              [
                ["Hard", "hard", HARD, (v: number) => String(v)],
                ["Soft", "soft", SOFT, (v: number) => `A,${v - 11}`],
                ["Pairs", "pair", PAIRS, (v: number) => (v === 11 ? "A,A" : `${v},${v}`)],
              ] as const
            ).map(([name, kind, values, fmt]) => (
              <fieldset key={kind}>
                <legend className="mb-1.5 text-xs text-muted">{name}</legend>
                <div className="flex flex-wrap gap-1.5">
                  {values.map((v) => {
                    const on = selectedType?.kind === kind && selectedType.v === v;
                    return (
                      <button
                        key={v}
                        onClick={() => pick(kind, v)}
                        aria-pressed={on}
                        className={cx(
                          "min-w-11 rounded-md px-2 py-1.5 text-sm font-semibold tabular-nums ring-1",
                          on ? "bg-primary text-on-primary ring-primary" : "ring-fg/12 hover:ring-fg/40",
                        )}
                      >
                        {fmt(v)}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>
        ) : (
          <div className="mt-3">
            <div className="flex min-h-12 flex-wrap items-center gap-1.5 rounded-lg bg-surface p-2 ring-1 ring-fg/10">
              {cards.map((c, i) => (
                <button key={i} onClick={() => setCards(cards.filter((_, j) => j !== i))} disabled={cards.length <= 2} aria-label={`Remove ${c}`} className="rounded-md bg-card-face px-2.5 py-1 font-card font-bold text-card-ink">
                  {c}
                </button>
              ))}
              <span className="ml-auto text-sm tabular-nums text-muted">
                {t.soft && t.total < 21 ? "Soft" : "Hard"} {t.total}
              </span>
            </div>
            <div className="mt-2 grid grid-cols-7 gap-1.5 sm:grid-cols-13" role="group" aria-label="Add a card">
              {RANKS.map((r) => {
                const next = totalOfRanks([...cards, r]).total;
                return (
                  <button
                    key={r}
                    disabled={next > 21 || cards.length >= 6}
                    onClick={() => setCards([...cards, r])}
                    className="rounded-md py-2 font-card font-bold ring-1 ring-fg/12 hover:ring-fg/40 disabled:opacity-25"
                    aria-label={`Add ${r}`}
                  >
                    {r}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2 text-sm">
              <button onClick={() => setCards(cards.slice(0, Math.max(2, cards.length - 1)))} className="rounded-md px-3 py-1 ring-1 ring-fg/15 hover:bg-fg/5">Remove last</button>
              <span className="self-center text-muted">Tap a rank to add it. Tap a chosen card to remove it.</span>
            </div>
            {cards.length < 2 ? <p className="mt-1 text-sm text-bad">Add at least two cards.</p> : null}
          </div>
        )}

        <h2 className="mt-6 text-sm font-semibold">Dealer shows</h2>
        <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-10" role="radiogroup" aria-label="Dealer upcard" onKeyDown={radioArrows((i) => setUp(UPCARDS[i]))}>
          {UPCARDS.map((u) => {
            // A typed "16 v K" keeps the K card but checks the 10, so the group always has one tab stop.
            const on = cardValue(up) === cardValue(u);
            return (
              <button
                key={u}
                role="radio"
                aria-checked={on}
                tabIndex={on ? 0 : -1}
                onClick={() => setUp(u)}
                className={cx("rounded-md py-2.5 font-card text-lg font-bold ring-1", on ? "bg-primary text-on-primary ring-primary" : "ring-fg/12 hover:ring-fg/40")}
              >
                {u}
              </button>
            );
          })}
        </div>

        <div className="mt-4 rounded-lg bg-surface px-3 ring-1 ring-fg/8">
          <Toggle label="This hand came from a split" hint="Affects doubling (DAS) and surrender." checked={afterSplit} onChange={setAfterSplit} />
        </div>
        <p className="mt-3 text-xs text-muted">
          Answers use your table rules: <b className="text-fg">{rulesLabel(rules)}</b>. Change them in Table settings and the answer updates.
        </p>
      </section>

      <section aria-label="Answer" className="rounded-2xl bg-surface p-5 ring-1 ring-fg/8 lg:sticky lg:top-20 lg:self-start">
        <div className="felt flex items-end justify-center gap-8 rounded-2xl px-4 py-5">
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-xs text-muted">Dealer</span>
            <PlayingCard key={`u${up}`} card={{ rank: up, suit: "S", id: -1 }} />
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <span className="text-xs text-muted">You</span>
            <div className="flex">
              {cards.map((c, i) => (
                <div key={`${i}${c}`} style={{ marginLeft: i ? "calc(var(--card-w) * -0.55)" : 0 }}>
                  <PlayingCard card={{ rank: c, suit: i % 2 ? "H" : "C", id: -2 - i }} />
                </div>
              ))}
            </div>
          </div>
        </div>

        {cards.length >= 2 ? (
          <>
            {/* Only the spot and the play are announced; the tables below would be read out on every click. */}
            <div aria-live="polite" aria-atomic="true">
              <p className="mt-5 text-sm text-muted">{advice.label}</p>
              <p className="font-display text-5xl text-good">{ACTION_NAMES[advice.action]}</p>
            </div>
            <p className="mt-1 text-sm text-muted">
              Chart says: {CODE_TEXT[advice.code]}.{advice.fallback ? ` ${advice.fallback}` : ""}
            </p>
            <p className="mt-3 max-w-[60ch] leading-relaxed">{advice.why}</p>

            <div className="mt-5">
              <h3 className="mb-1.5 text-sm font-semibold">What each play is worth</h3>
              <EVTable evs={evs} best={advice.action} />
            </div>

            {devAny ? (
              <div className="mt-5 rounded-lg bg-shade/20 p-3 ring-1 ring-fg/8">
                <label htmlFor="tc" className="flex items-baseline justify-between text-sm font-semibold">
                  <span>If you count cards: true count</span>
                  <span className="tabular-nums">{tc >= 0 ? "+" : ""}{tc}</span>
                </label>
                <input id="tc" type="range" min={-5} max={8} value={tc} onChange={(e) => setTc(Number(e.target.value))} className="mt-2 w-full accent-[var(--color-accent)]" />
                {dev ? <p className={cx("mt-1 text-sm leading-relaxed", dev.active ? "text-accent" : "text-muted")}>{dev.text}</p> : null}
              </div>
            ) : null}

            <div className="mt-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">Simulate it</h3>
                <button onClick={runSim} disabled={simming || !two} className="rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ring-fg/20 hover:bg-fg/5 disabled:opacity-40">
                  {simming ? "Dealing 6,000 rounds per play…" : sim ? "Run again" : "Deal 6,000 rounds per play"}
                </button>
              </div>
              {!two ? <p className="mt-1 text-xs text-muted">Simulation works on two-card starting hands.</p> : null}
              {sim ? (
                <table className="mt-2 w-full text-sm tabular-nums">
                  <thead className="text-xs text-muted">
                    <tr>
                      <th className="py-1 text-left font-normal">Play</th>
                      <th className="text-right font-normal">Win</th>
                      <th className="text-right font-normal">Push</th>
                      <th className="text-right font-normal">Lose</th>
                      <th className="text-right font-normal">Avg per $1</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sim.map((r) => (
                      <tr key={r.action} className={cx(r.action === advice.action && "text-good")}>
                        <td className="py-1 font-semibold">{ACTION_NAMES[r.action]}</td>
                        {r.action === "surrender" ? (
                          <td colSpan={3} className="text-right text-muted">Always lose half the bet</td>
                        ) : (
                          <>
                            <td className="text-right">{(r.win * 100).toFixed(1)}%</td>
                            <td className="text-right">{(r.push * 100).toFixed(1)}%</td>
                            <td className="text-right">{(r.lose * 100).toFixed(1)}%</td>
                          </>
                        )}
                        <td className="text-right">{r.ev >= 0 ? "+" : "−"}{Math.abs(r.ev).toFixed(3)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <caption className="caption-bottom pt-1.5 text-left text-[11px] text-muted">
                    Real dealt rounds from an 8-deck shoe, best play after the first decision, dealer blackjacks excluded. Sampling noise is about ±0.03.
                  </caption>
                </table>
              ) : null}
            </div>

            <div className="mt-6 flex flex-wrap gap-2">
              <button onClick={playOut} disabled={!two || !between} className="rounded-lg bg-primary px-4 py-2.5 font-bold text-on-primary hover:bg-primary-hover disabled:opacity-40" aria-describedby={!between ? "play-busy" : undefined}>
                Play this hand at the table
              </button>
              {!between ? (
                <p id="play-busy" className="self-center text-xs text-muted">
                  <Link href="/" className="underline underline-offset-2 hover:text-fg">Finish the hand at the table</Link> first.
                </p>
              ) : null}
              {spotNow ? (
                <>
                  <button onClick={() => drill([spotNow], `Drill: ${advice.label}`)} className="rounded-lg px-4 py-2.5 font-semibold ring-1 ring-fg/20 hover:bg-fg/5">
                    Drill this spot
                  </button>
                  <button
                    onClick={() => drill(UPCARDS.map((u) => ({ ...spotNow, up: u })), `Drill: ${advice.label.replace(/ vs .*/, "")} vs every upcard`)}
                    className="rounded-lg px-4 py-2.5 font-semibold ring-1 ring-fg/20 hover:bg-fg/5"
                  >
                    Drill vs every upcard
                  </button>
                </>
              ) : null}
            </div>
            <p className="mt-3 text-xs text-muted">
              Want the whole picture? <Link href="/chart" className="underline underline-offset-2 hover:text-fg">Open the strategy chart</Link>.
            </p>
          </>
        ) : null}
      </section>
    </div>
  );
}
