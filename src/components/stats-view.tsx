"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { DRILL_SETS, parseLabel, spotLabel, type Spot } from "@/session/drills";
import { computeStats } from "@/session/stats";
import { useTable } from "./table-provider";
import { ACTION_NAMES, cx, money, signedMoney, Toggle } from "./ui";

function Tile({ label, value, note, tone }: { label: string; value: string; note?: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl bg-panel p-4 ring-1 ring-white/8">
      <p className="text-xs text-chalk-dim">{label}</p>
      <p className={cx("font-display text-3xl tabular-nums", tone === "good" && "text-good", tone === "bad" && "text-bad")}>{value}</p>
      {note ? <p className="mt-0.5 text-xs text-chalk-dim">{note}</p> : null}
    </div>
  );
}

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return <p className="text-sm text-chalk-dim">Play a few hands to see your bankroll line.</p>;
  const w = 600, h = 120;
  const min = Math.min(...points), max = Math.max(...points);
  const span = max - min || 1;
  const xy = points.map((p, i) => [(i / (points.length - 1)) * w, h - ((p - min) / span) * (h - 8) - 4]);
  const d = xy.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const up = points[points.length - 1] >= points[0];
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-32 w-full" role="img" aria-label={`Bankroll from ${money(points[0])} to ${money(points[points.length - 1])} over ${points.length} hands`}>
      <path d={d} fill="none" stroke={up ? "var(--color-good)" : "var(--color-bad)"} strokeWidth="2" vectorEffect="non-scaling-stroke" />
      <text x="4" y="12" fontSize="11" fill="var(--color-chalk-dim)">{money(max)}</text>
      <text x="4" y={h - 4} fontSize="11" fill="var(--color-chalk-dim)">{money(min)}</text>
    </svg>
  );
}

export function StatsView() {
  const { state, dispatch, ready } = useTable();
  const router = useRouter();
  const [withDrills, setWithDrills] = useState(true);
  const s = useMemo(() => computeStats(state.session, { includeDrills: withDrills }), [state.session, withDrills]);
  const mistakes = useMemo(() => [...state.session.decisions].reverse().filter((d) => !d.correct).slice(0, 8), [state.session]);

  const drill = (spots: Spot[], name: string) => {
    dispatch({ type: "startDrill", drill: { id: "stats", name, spots } });
    router.push("/");
  };

  if (!ready) return null;

  if (s.decisions === 0)
    return (
      <div className="mx-auto w-full max-w-[1100px] p-6">
        <h1 className="font-display text-4xl">Your stats</h1>
        <p className="mt-2 max-w-[55ch] text-chalk-dim">
          Nothing recorded yet. Every decision you make at the table or in a drill gets graded against basic strategy and shows up here: accuracy by hand type, your costliest leaks, and how you play after a loss.
        </p>
        <div className="mt-5 flex gap-2">
          <Link href="/" className="rounded-lg bg-chalk px-4 py-2.5 font-bold text-felt-deep">Play a hand</Link>
          <Link href="/lab" className="rounded-lg px-4 py-2.5 font-semibold ring-1 ring-white/20">Open the Scenario Lab</Link>
        </div>
      </div>
    );

  const leakSpots = s.leaks.slice(0, 8).map((l) => parseLabel(l.label)).filter(Boolean) as Spot[];
  const tiltGap = s.tilt.afterLoss !== null && s.tilt.afterWin !== null ? s.tilt.afterWin - s.tilt.afterLoss : null;

  return (
    <div className="mx-auto w-full max-w-[1100px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Your stats</h1>
          <p className="text-chalk-dim">Graded against basic strategy for the rules in play at the time.</p>
        </div>
        <div className="w-64 rounded-lg bg-panel px-3 ring-1 ring-white/8">
          <Toggle label="Include drills" checked={withDrills} onChange={setWithDrills} />
        </div>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Tile label="Decision accuracy" value={`${(s.accuracy * 100).toFixed(1)}%`} note={`${s.correct} of ${s.decisions} decisions`} tone={s.accuracy >= 0.95 ? "good" : s.accuracy < 0.85 ? "bad" : undefined} />
        <Tile label="EV given up" value={`${s.evLoss.toFixed(2)} bets`} note={s.decisions ? `${((s.evLoss / s.decisions) * 100).toFixed(2)}% of a bet per decision` : undefined} tone={s.evLoss > 1 ? "bad" : undefined} />
        <Tile label="Streak" value={String(s.streak)} note={`Best run: ${s.bestStreak} correct in a row`} />
        <Tile label="Result" value={signedMoney(s.net)} note={`${s.rounds} hands. Results swing; accuracy is what you control.`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="rounded-xl bg-panel p-4 ring-1 ring-white/8">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Costliest leaks</h2>
            {leakSpots.length ? (
              <button onClick={() => drill(leakSpots, "Drill: my leaks")} className="rounded-md bg-chalk px-3 py-1.5 text-sm font-bold text-felt-deep">
                Drill my top {leakSpots.length}
              </button>
            ) : null}
          </div>
          {s.leaks.length === 0 ? (
            <p className="mt-2 text-sm text-good">No leaks: every decision so far matched the book.</p>
          ) : (
            <table className="mt-3 w-full text-sm">
              <thead className="text-xs text-chalk-dim">
                <tr>
                  <th className="py-1 text-left font-normal">Spot</th>
                  <th className="text-left font-normal">You usually</th>
                  <th className="text-left font-normal">Book</th>
                  <th className="text-right font-normal">Missed</th>
                  <th className="text-right font-normal">EV lost</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {s.leaks.slice(0, 10).map((l) => {
                  const spot = parseLabel(l.label);
                  return (
                    <tr key={l.label} className="border-t border-white/5">
                      <td className="py-2 font-semibold">
                        <Link href={`/lab?cards=${l.sample.cards.join(",")}&up=${l.sample.up}`} className="underline-offset-2 hover:underline">{l.label}</Link>
                      </td>
                      <td className="text-bad">{ACTION_NAMES[l.usual]}</td>
                      <td className="text-good">{ACTION_NAMES[l.correctPlay]}</td>
                      <td className="text-right tabular-nums">{l.misses}/{l.seen}</td>
                      <td className="text-right tabular-nums">{l.evLoss.toFixed(2)}</td>
                      <td className="text-right">
                        {spot ? (
                          <button onClick={() => drill([spot], `Drill: ${spotLabel(spot)}`)} className="text-xs font-semibold text-hint underline underline-offset-2">
                            Drill
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>

        <section className="rounded-xl bg-panel p-4 ring-1 ring-white/8">
          <h2 className="font-display text-2xl">By hand type</h2>
          <ul className="mt-3 space-y-3">
            {s.bySpot.map((b) => (
              <li key={b.spot}>
                <div className="flex justify-between text-sm">
                  <span className="font-semibold">{b.name}</span>
                  <span className="tabular-nums text-chalk-dim">
                    {(b.accuracy * 100).toFixed(0)}% of {b.total}{b.evLoss > 0.005 ? `, −${b.evLoss.toFixed(2)} bets` : ""}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-white/8" aria-hidden>
                  <div className={cx("h-2 rounded-full", b.accuracy >= 0.95 ? "bg-good" : b.accuracy >= 0.85 ? "bg-chalk" : "bg-bad")} style={{ width: `${b.accuracy * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded-xl bg-panel p-4 ring-1 ring-white/8">
          <h2 className="font-display text-2xl">Tilt check</h2>
          {tiltGap === null ? (
            <p className="mt-2 text-sm text-chalk-dim">Needs a few more hands after both wins and losses.</p>
          ) : (
            <>
              <div className="mt-3 grid grid-cols-2 gap-3 text-center">
                <div>
                  <p className="font-display text-3xl tabular-nums">{(s.tilt.afterWin! * 100).toFixed(0)}%</p>
                  <p className="text-xs text-chalk-dim">accuracy after a win or push ({s.tilt.afterWinN})</p>
                </div>
                <div>
                  <p className={cx("font-display text-3xl tabular-nums", tiltGap > 0.05 && "text-bad")}>{(s.tilt.afterLoss! * 100).toFixed(0)}%</p>
                  <p className="text-xs text-chalk-dim">accuracy after a loss ({s.tilt.afterLossN})</p>
                </div>
              </div>
              <p className="mt-3 text-sm leading-relaxed">
                {tiltGap > 0.05
                  ? "Your decisions slip after losing hands. That's tilt. Try a deliberate pause before the next deal, or switch the coach to Live for a few shoes."
                  : "No sign of tilt: you play the same after a loss as after a win."}
              </p>
            </>
          )}
        </section>

        <section className="rounded-xl bg-panel p-4 ring-1 ring-white/8">
          <h2 className="font-display text-2xl">Bankroll</h2>
          <Sparkline points={s.bankrollCurve.slice(-300)} />
          <p className="text-xs text-chalk-dim">Table hands only. Short-run results are mostly variance; judge yourself on accuracy and EV given up.</p>
        </section>
      </div>

      {mistakes.length ? (
        <section className="mt-6 rounded-xl bg-panel p-4 ring-1 ring-white/8">
          <h2 className="font-display text-2xl">Recent mistakes</h2>
          <ol className="mt-2 divide-y divide-white/5">
            {mistakes.map((m) => (
              <li key={m.id} className="py-2.5 text-sm">
                <div className="flex flex-wrap items-baseline gap-x-3">
                  <Link href={`/lab?cards=${m.cards.join(",")}&up=${m.up}`} className="font-semibold hover:underline">{m.label}</Link>
                  <span className="text-chalk-dim">
                    {m.cards.join(" ")} vs {m.up}. You <span className="text-bad">{ACTION_NAMES[m.chosen]?.toLowerCase()}</span>, book <span className="text-good">{ACTION_NAMES[m.recommended]?.toLowerCase()}</span>
                  </span>
                  <span className="ml-auto text-xs tabular-nums text-chalk-dim">−{m.evLoss.toFixed(3)}{m.drill ? ", drill" : ""}</span>
                </div>
                <p className="mt-0.5 text-chalk-dim leading-relaxed">{m.why}</p>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section className="mt-6">
        <h2 className="font-display text-2xl">Practice sets</h2>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {DRILL_SETS.map((d) => (
            <button key={d.id} onClick={() => drill(d.spots(), d.name)} className="rounded-xl bg-panel p-4 text-left ring-1 ring-white/8 hover:ring-white/30">
              <span className="block font-semibold">{d.name}</span>
              <span className="block text-sm text-chalk-dim">{d.blurb}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
