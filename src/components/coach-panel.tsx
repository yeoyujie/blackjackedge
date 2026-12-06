"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { trueCount } from "@/engine/shoe";
import { deviationFor, insuranceNote } from "@/strategy/deviations";
import { DRILL_SETS, parseLabel, spotLabel } from "@/session/drills";
import { computeStats } from "@/session/stats";
import { adviceFor, currentSituation, type Feedback } from "@/session/table-store";
import { COACH_MODES } from "@/session/types";
import { EVTable } from "./ev-table";
import { useTable } from "./table-provider";
import { ACTION_NAMES, cx, Kbd, money, Segmented } from "./ui";

function Panel({ children, tone = "plain", title }: { children: React.ReactNode; tone?: "plain" | "warn" | "accent" | "good"; title?: string }) {
  return (
    <section
      className={cx(
        "rounded-xl p-4 ring-1",
        tone === "warn" && "bg-bad/10 ring-bad/50",
        tone === "accent" && "bg-accent/8 ring-accent/40",
        tone === "good" && "bg-good/8 ring-good/40",
        tone === "plain" && "bg-surface ring-fg/8",
      )}
    >
      {title ? <h3 className="mb-1.5 text-sm font-bold text-fg">{title}</h3> : null}
      {children}
    </section>
  );
}

export function CoachPanel() {
  const { state, dispatch } = useTable();
  const router = useRouter();
  const { game, settings, warning, roundDecisions, feedback } = state;
  const mode = settings.coach;
  const tc = trueCount(game.shoe);
  const help = useMemo(() => adviceFor(game), [game]);
  const situ = currentSituation(game);
  const stats = useMemo(() => computeStats(state.session, { includeDrills: false }), [state.session]);

  const showHint = !!help && !warning && (mode === "guided" || state.hintVisible);
  const between = game.phase === "betting" || game.phase === "settled";
  // One region that stays mounted, so screen readers hear each change (a region that mounts with its text stays silent).
  const said = warning
    ? `Hold on: ${warning.advice.label}. You chose ${ACTION_NAMES[warning.action]}. The book play is ${ACTION_NAMES[warning.advice.action]}.`
    : [feedback && mode !== "silent" && feedbackText(feedback), showHint && help && `Book play: ${ACTION_NAMES[help.advice.action]}.`].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-3">
      <p className="sr-only" aria-live="polite">{said}</p>
      {warning ? (
        <Panel tone="warn" title={`Hold on: ${warning.advice.label}`}>
          <p className="text-sm">
            You chose <b>{ACTION_NAMES[warning.action]}</b>. The book play is <b className="text-good">{ACTION_NAMES[warning.advice.action]}</b>.
          </p>
          <p className="mt-1.5 text-sm text-muted leading-relaxed">{warning.advice.why}</p>
          <div className="mt-3">
            <EVTable evs={warning.evs} best={warning.advice.action} chosen={warning.action} compact />
          </div>
          <p className="mt-2 text-[11px] text-muted">This attempt is already recorded as a miss.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => dispatch({ type: "dismissWarning" })} className="rounded-md bg-primary px-3 py-1.5 text-sm font-bold text-on-primary">
              Change my play <Kbd>Esc</Kbd>
            </button>
            <button onClick={() => dispatch({ type: "act", action: warning.action, force: true })} className="rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ring-fg/20 hover:bg-fg/5">
              {ACTION_NAMES[warning.action]} anyway <Kbd>Enter</Kbd>
            </button>
          </div>
        </Panel>
      ) : null}

      {showHint && help ? (
        <Panel tone="accent" title={help.advice.label}>
          <p className="font-display text-2xl text-accent">{ACTION_NAMES[help.advice.action]}</p>
          {help.advice.fallback ? <p className="text-xs text-muted">{help.advice.fallback}</p> : null}
          <p className="mt-1.5 text-sm leading-relaxed">{help.advice.why}</p>
          <div className="mt-3">
            <EVTable evs={help.evs} best={help.advice.action} compact />
          </div>
          {settings.showCount && situ ? <DeviationLine cards={situ.cards} up={situ.dealerUp} tc={tc} canSurrender={situ.canSurrender} /> : null}
        </Panel>
      ) : null}

      {game.phase === "player" && !showHint && !warning && mode !== "silent" ? (
        <p className="px-1 text-sm text-muted">
          Not sure? <button className="underline underline-offset-2 hover:text-fg" onClick={() => dispatch({ type: "toggleHint", show: true })}>Show the book play</button> <Kbd>?</Kbd>
        </p>
      ) : null}

      {game.phase === "insurance" ? (
        <Panel tone="accent" title="Insurance?">
          <p className="text-sm leading-relaxed">{insuranceNote(settings.showCount ? tc : 0)}</p>
        </Panel>
      ) : null}

      {feedback && mode !== "silent" && !warning && game.phase === "player" ? <FeedbackLine /> : null}

      {between && roundDecisions.length > 0 ? <HandReview /> : null}

      {between ? (
        <Panel title="Before you deal">
          <ul className="space-y-2 text-sm">
            <BetGuardrail bet={state.bet} bankroll={game.bankroll} />
            {stats.tilt.lossStreak >= 3 ? (
              <li className="leading-relaxed">
                <b>{stats.tilt.lossStreak} losses in a row.</b> That’s ordinary variance: a basic-strategy player loses about 48% of decided hands. Keep your bet steady, because chasing losses is how a bad run becomes a bad night.
              </li>
            ) : null}
            {settings.showCount ? (
              <li className="leading-relaxed">
                True count <b className="tabular-nums">{tc >= 0 ? "+" : ""}{tc.toFixed(1)}</b>. {tc >= 2 ? "The shoe favours you, so counters raise their bet here (about 1 unit per +1 above +1)." : "No edge yet. Counters stay at the table minimum."}
              </li>
            ) : null}
            {stats.leaks[0] ? (
              <li className="leading-relaxed">
                Costliest leak: <b>{stats.leaks[0].label}</b>. You {ACTION_NAMES[stats.leaks[0].usual]?.toLowerCase()} where the book says {ACTION_NAMES[stats.leaks[0].correctPlay]?.toLowerCase()} ({stats.leaks[0].misses} of {stats.leaks[0].seen}).{" "}
                <button
                  className="font-semibold text-accent underline underline-offset-2"
                  onClick={() => {
                    const spot = parseLabel(stats.leaks[0].label);
                    if (spot) dispatch({ type: "startDrill", drill: { id: "leak", name: `Drill: ${spotLabel(spot)}`, spots: [spot] } });
                    router.push("/");
                  }}
                >
                  Drill it
                </button>
              </li>
            ) : null}
          </ul>
        </Panel>
      ) : null}

      {between && !state.drill ? (
        <details className="group rounded-xl bg-surface ring-1 ring-fg/8">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-bold marker:hidden">
            Practice a hand type <span className="font-normal text-muted">: deal only the spots you choose</span>
          </summary>
          <div className="grid gap-1.5 px-3 pb-3">
            {DRILL_SETS.map((d) => (
              <button key={d.id} onClick={() => dispatch({ type: "startDrill", drill: { id: d.id, name: d.name, spots: d.spots() } })} className="rounded-lg px-3 py-2 text-left ring-1 ring-fg/10 hover:ring-fg/30">
                <span className="block text-sm font-semibold">{d.name}</span>
                <span className="block text-xs text-muted">{d.blurb}</span>
              </button>
            ))}
            <Link href="/lab" className="px-1 pt-1 text-xs text-accent underline underline-offset-2">Or pick one exact spot in the Scenario Lab</Link>
          </div>
        </details>
      ) : null}

      <div className="flex items-center gap-2 px-1 lg:hidden">
        <span className="text-xs text-muted">Coach</span>
        <Segmented size="sm" label="Coach mode" value={mode} onChange={(coach) => dispatch({ type: "settings", patch: { coach } })} options={COACH_MODES.map((m) => ({ value: m.id, label: m.name }))} />
      </div>
      <p className="px-1 text-xs text-muted">
        Coach: <b className="text-fg">{COACH_MODES.find((m) => m.id === mode)!.name}</b>. {COACH_MODES.find((m) => m.id === mode)!.blurb}
      </p>
    </div>
  );
}

function DeviationLine({ cards, up, tc, canSurrender }: { cards: readonly import("@/engine/cards").Rank[]; up: import("@/engine/cards").Rank; tc: number; canSurrender: boolean }) {
  const d = deviationFor(cards, up, tc, canSurrender);
  if (!d) return null;
  return <p className={cx("mt-2 rounded-md px-2 py-1.5 text-xs leading-relaxed", d.active ? "bg-accent/15 text-fg" : "bg-fg/5 text-muted")}>{d.text}</p>;
}

const feedbackText = (f: Feedback) =>
  f.correct
    ? `Correct. ${f.advice.label}: ${ACTION_NAMES[f.chosen]}.`
    : `Missed. ${f.advice.label}: book play was ${ACTION_NAMES[f.advice.action]}${f.evLoss > 0.0005 ? `, costing ${f.evLoss.toFixed(3)} bets` : ""}.`;

function FeedbackLine() {
  const { state } = useTable();
  const f = state.feedback!;
  return (
    <p key={f.key} className={cx("pop rounded-lg px-3 py-2 text-sm ring-1", f.correct ? "bg-good/10 ring-good/40" : "bg-bad/10 ring-bad/40")}>
      {f.correct ? (
        <>
          <b className="text-good">Correct.</b> {f.advice.label}: {ACTION_NAMES[f.chosen]}.
        </>
      ) : (
        <>
          <b className="text-bad">Missed.</b> {f.advice.label}: book play was {ACTION_NAMES[f.advice.action]}
          {f.evLoss > 0.0005 ? `, costing ${f.evLoss.toFixed(3)} bets` : ""}.
        </>
      )}
    </p>
  );
}

function HandReview() {
  const { state } = useTable();
  const ds = state.roundDecisions;
  const misses = ds.filter((d) => !d.correct);
  const perfect = misses.length === 0;
  return (
    <Panel tone={perfect ? "good" : "plain"} title={perfect ? `Clean hand: ${ds.length}/${ds.length} book plays` : `Hand review: ${ds.length - misses.length}/${ds.length} book plays`}>
      <ol className="space-y-2.5">
        {ds.map((d) => (
          <li key={d.id} className="text-sm">
            <div className="flex items-baseline gap-2">
              <span aria-hidden className={d.correct ? "text-good" : "text-bad"}>{d.correct ? "✓" : "✗"}</span>
              <span className="font-semibold">{d.label}</span>
              <span className="ml-auto text-xs text-muted">{ACTION_NAMES[d.chosen]}</span>
            </div>
            {!d.correct ? (
              <div className="ml-5 mt-0.5 text-muted leading-relaxed">
                Book: <b className="text-good">{ACTION_NAMES[d.recommended]}</b>
                {d.evLoss > 0.0005 ? <> (you gave up {d.evLoss.toFixed(3)} bets, about {money(d.evLoss * state.game.lastBet)} at this stake)</> : null}. {d.why}
              </div>
            ) : null}
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function BetGuardrail({ bet, bankroll }: { bet: number; bankroll: number }) {
  const pct = bankroll > 0 ? (bet / bankroll) * 100 : 100;
  const units = bankroll > 0 ? Math.floor(bankroll / Math.max(bet, 1)) : 0;
  const tone = pct <= 2 ? "text-good" : pct <= 5 ? "text-fg" : "text-bad";
  return (
    <li className="leading-relaxed">
      Bet is <b className={cx("tabular-nums", tone)}>{pct.toFixed(1)}%</b> of your bankroll ({units} bets deep).{" "}
      {pct <= 2
        ? "Disciplined. A normal losing streak won't knock you out."
        : pct <= 5
          ? "Aggressive. Swings of 20+ bets happen often; 1–2% per hand is the usual guardrail."
          : "Risk of ruin is high. Ordinary variance can wipe this out within a session. Try 1–2%."}
    </li>
  );
}
