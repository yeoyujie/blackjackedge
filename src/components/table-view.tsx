"use client";

import { useEffect, useMemo } from "react";
import { legalActions, type PlayerAction } from "@/engine/game";
import { composition, cutCardReached, decksRemaining, penetrationUsed, trueCount } from "@/engine/shoe";
import { adviceFor, type DealSpeed } from "@/session/table-store";
import { CoachPanel } from "./coach-panel";
import { FeltPrint } from "./felt-print";
import { CardFan, PlayerHandView, TotalBadge } from "./hand-view";
import { useTable } from "./table-provider";
import { ACTION_NAMES, cx, Kbd, money, signedMoney } from "./ui";

const SPEED_MS: Record<DealSpeed, number> = { slow: 450, normal: 260, fast: 130, instant: 0 };

const ACTIONS: { a: PlayerAction; key: string }[] = [
  { a: "hit", key: "H" },
  { a: "stand", key: "S" },
  { a: "double", key: "D" },
  { a: "split", key: "P" },
  { a: "surrender", key: "R" },
];

const WHY_DISABLED: Record<PlayerAction, string> = {
  hit: "No hand to hit.",
  stand: "No hand to stand.",
  double: "Double needs two cards, enough bankroll, and a total the table allows.",
  split: "Split needs a pair, enough bankroll, and room for another hand.",
  surrender: "Surrender is only allowed as your first decision, and only if the table offers it.",
};

const CHIPS = [
  { v: 1, c: "#f4f1e6", t: "#1c1a17" },
  { v: 5, c: "#c0392b", t: "#fff" },
  { v: 25, c: "#1f8a4c", t: "#fff" },
  { v: 100, c: "#1c1a17", t: "#fff" },
  { v: 500, c: "#6b3fa0", t: "#fff" },
];

export function TableView() {
  const { state, dispatch, ready } = useTable();
  const { game, settings, warning, drill } = state;
  const ms = SPEED_MS[settings.dealSpeed];
  const legal = legalActions(game);
  const help = useMemo(() => adviceFor(game), [game]);
  const between = game.phase === "betting" || game.phase === "settled";
  const canDeal = between && state.bet > 0 && state.bet <= game.bankroll;
  const guided = settings.coach === "guided" && help && !warning ? help.advice.action : null;

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, dialog[open]")) return;
      const k = e.key.toLowerCase();
      if (warning) {
        if (k === "escape") return void dispatch({ type: "dismissWarning" });
        if (k === "enter") return e.preventDefault(), void dispatch({ type: "act", action: warning.action, force: true });
      }
      if (game.phase === "insurance") {
        if (k === "i" || k === "y") return void dispatch({ type: "insurance", take: true });
        if (k === "n") return void dispatch({ type: "insurance", take: false });
        return;
      }
      if (between && (k === "n" || k === " " || k === "enter")) {
        e.preventDefault();
        return void dispatch({ type: "deal" });
      }
      if (between && k === "]") return void dispatch({ type: "setBet", bet: state.bet * 2 });
      if (between && k === "[") return void dispatch({ type: "setBet", bet: Math.max(1, Math.floor(state.bet / 2)) });
      if (k === "?" || k === "/") return void dispatch({ type: "toggleHint" });
      const map: Record<string, PlayerAction> = { h: "hit", s: "stand", d: "double", p: "split", r: "surrender" };
      if (map[k] && game.phase === "player") dispatch({ type: "act", action: map[k] });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch, game.phase, between, warning, state.bet]);

  // ---------- animation timing ----------
  const firstDeal = game.hands.length === 1 && game.hands[0].cards.length === 2 && game.dealer.length === 2;
  const dealDelay = (order: number) => (firstDeal ? order * ms * 0.7 : 0);
  const dealerExtra = Math.max(0, game.dealer.length - 2);
  const dealerDelays = game.dealer.map((_, i) => (i < 2 ? dealDelay(i * 2 + 1) : ms * 0.6 + (i - 2) * ms * 1.1));
  const resultDelay = game.phase === "settled" ? ms * 0.6 + dealerExtra * ms * 1.1 + 80 : 0;

  if (!ready)
    return (
      <div className="felt m-3 flex flex-1 items-center justify-center rounded-[2rem] text-muted">Shuffling…</div>
    );

  const shoeUsed = penetrationUsed(game.shoe);
  const net = game.phase === "settled" ? game.hands.reduce((s, h) => s + (h.net ?? 0), 0) + (game.insuranceNet ?? 0) : null;

  return (
    <div
      data-speed={settings.dealSpeed}
      style={{ ["--deal-ms" as string]: `${ms}ms` }}
      className="mx-auto grid w-full max-w-[1400px] flex-1 gap-4 p-3 lg:grid-cols-[minmax(0,1fr)_360px] lg:p-4"
    >
      <div className="flex min-w-0 flex-col gap-3">
        {/* ---------- the felt ---------- */}
        <section className="felt relative flex min-h-[460px] flex-1 flex-col rounded-[2rem] px-4 pt-5 pb-6 sm:px-8" aria-label="Blackjack table">
          <div className="flex items-start justify-between gap-3 text-xs">
            {settings.showCount ? <CountHUD /> : <span />}
            <div className="text-right" aria-label="Shoe">
              <div className="flex items-center justify-end gap-2 text-muted">
                <span>{settings.rules.decks}-deck shoe</span>
                {cutCardReached(game.shoe) ? (
                  <span className="rounded-full bg-bad/20 px-2 py-0.5 font-semibold text-bad">Cut card out: shuffle next hand</span>
                ) : game.freshShoe && game.roundId <= 1 ? null : game.freshShoe ? (
                  <span className="rounded-full bg-accent/20 px-2 py-0.5 font-semibold text-accent">Fresh shoe</span>
                ) : null}
              </div>
              <div className="relative mt-1.5 ml-auto h-1.5 w-36 rounded-full bg-shade/35" title={`${Math.round(shoeUsed * 100)}% dealt`}>
                <div className="absolute inset-y-0 left-0 rounded-full bg-primary/70" style={{ width: `${shoeUsed * 100}%` }} />
                <div className="absolute -top-1 -bottom-1 w-0.5 bg-bad" style={{ left: `${settings.rules.penetration * 100}%` }} title="Cut card" />
              </div>
            </div>
          </div>

          {drill ? (
            <div className="mx-auto mt-2 flex items-center gap-3 rounded-full bg-accent/15 px-4 py-1.5 text-sm ring-1 ring-accent/40">
              <span>
                <b>{drill.name}</b>
                <span className="text-muted">: {drill.spots.length} spot{drill.spots.length === 1 ? "" : "s"}, played out against the dealer</span>
              </span>
              <button onClick={() => dispatch({ type: "stopDrill" })} className="font-semibold text-accent underline underline-offset-2">
                Back to the shoe
              </button>
            </div>
          ) : null}

          {/* Dealer and player sit in one centered stack so you can compare them at a glance. */}
          <div className="flex flex-1 flex-col items-center justify-center py-2">
            {/* dealer */}
            <div className="flex flex-col items-center gap-2" aria-label="Dealer">
              <div className="min-h-[calc(var(--card-w)*1.4)]">
                {game.dealer.length ? (
                  <CardFan cards={game.dealer} delays={dealerDelays} hiddenIndex={game.holeRevealed ? undefined : 1} flipIndex={game.holeRevealed ? 1 : undefined} />
                ) : null}
              </div>
              <div className="min-h-7">
                <TotalBadge cards={game.holeRevealed ? game.dealer : game.dealer.slice(0, 1)} show={settings.showTotals && game.dealer.length > 0} />
              </div>
            </div>

            <div className="w-full max-w-[520px]">
              <FeltPrint rules={settings.rules} />
            </div>

            {/* center message */}
            <div className="-mt-3 mb-4 flex min-h-10 items-center justify-center text-center" aria-live="polite">
              {game.phase === "betting" ? (
                <p className="font-display display-italic text-xl text-fg/80">Place your bet and deal.</p>
              ) : game.phase === "insurance" ? (
                <p className="font-display display-italic text-xl">Dealer shows an ace. Insurance?</p>
              ) : net !== null ? (
                <p className={cx("pop font-display text-3xl", net > 0 ? "text-good" : net < 0 ? "text-bad" : "text-fg")} style={{ animationDelay: `${resultDelay}ms` }}>
                  {net === 0 ? "Push" : signedMoney(net)}
                </p>
              ) : null}
            </div>

            {/* player */}
            <div className="flex min-h-[calc(var(--card-w)*1.4+2.25rem)] flex-wrap items-end justify-center gap-2 sm:gap-4" aria-label="Your hands">
              {game.hands.map((h, i) => (
                <PlayerHandView
                  key={i}
                  hand={h}
                  active={game.phase === "player" && i === game.active}
                  multi={game.hands.length > 1}
                  showTotal={settings.showTotals}
                  delays={h.cards.map((_, j) => (i === 0 && game.hands.length === 1 ? dealDelay(j * 2) : 0))}
                  resultDelay={resultDelay}
                />
              ))}
            </div>
          </div>
        </section>

        {/* ---------- controls ---------- */}
        <section aria-label="Actions" className="rounded-2xl bg-surface p-3 ring-1 ring-fg/8">
          {game.phase === "player" ? (
            <div className="grid grid-cols-5 gap-2">
              {ACTIONS.map(({ a, key }) => {
                const ok = legal.has(a);
                return (
                  <button
                    key={a}
                    disabled={!ok}
                    title={ok ? `${ACTION_NAMES[a]} (${key})` : WHY_DISABLED[a]}
                    onClick={() => dispatch({ type: "act", action: a })}
                    className={cx(
                      "flex min-h-14 flex-col items-center justify-center gap-1 rounded-xl px-1 font-bold transition-[transform,background] active:scale-[0.97]",
                      a === "hit" || a === "stand" ? "bg-primary text-on-primary hover:bg-primary-hover" : "bg-surface-2 text-fg ring-1 ring-fg/10 hover:bg-line",
                      !ok && "opacity-30 cursor-not-allowed active:scale-100",
                      guided === a && "guide-ring",
                      warning?.action === a && "ring-2 ring-bad",
                    )}
                  >
                    <span className="text-[13px] sm:text-base">{ACTION_NAMES[a]}</span>
                    <Kbd>{key}</Kbd>
                  </button>
                );
              })}
            </div>
          ) : game.phase === "insurance" ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => dispatch({ type: "insurance", take: false })}
                className={cx("min-h-14 rounded-xl bg-primary font-bold text-on-primary hover:bg-primary-hover", settings.coach === "guided" && "guide-ring")}
              >
                No insurance <Kbd>N</Kbd>
              </button>
              <button onClick={() => dispatch({ type: "insurance", take: true })} className="min-h-14 rounded-xl bg-surface-2 font-bold ring-1 ring-fg/10 hover:bg-line">
                Insure for {money(game.hands[0].bet / 2)} <Kbd>I</Kbd>
              </button>
            </div>
          ) : (
            <BetControls canDeal={canDeal} />
          )}
        </section>
      </div>

      <aside aria-label="Coach" className="min-w-0">
        <CoachPanel />
      </aside>
    </div>
  );
}

function BetControls({ canDeal }: { canDeal: boolean }) {
  const { state, dispatch } = useTable();
  const { game } = state;
  const broke = game.bankroll < 1;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center gap-1.5" role="group" aria-label="Add chips">
        {CHIPS.map((c) => (
          <button
            key={c.v}
            onClick={() => dispatch({ type: "setBet", bet: state.bet + c.v })}
            disabled={c.v > game.bankroll}
            className="grid h-11 w-11 place-items-center rounded-full text-xs font-extrabold shadow-md transition-transform hover:-translate-y-0.5 disabled:opacity-30"
            style={{ background: `radial-gradient(circle, ${c.c} 52%, transparent 53%), repeating-conic-gradient(${c.c} 0 20deg, #fff 20deg 30deg)`, color: c.t }}
            aria-label={`Add $${c.v}`}
          >
            {c.v}
          </button>
        ))}
        <button onClick={() => dispatch({ type: "setBet", bet: 0 })} className="ml-1 rounded-md px-2 py-1 text-xs text-muted hover:text-fg">
          Clear
        </button>
      </div>
      <div className="flex items-baseline gap-2">
        <span className="text-xs text-muted">Bet</span>
        <span className="font-display text-2xl tabular-nums">{money(state.bet)}</span>
        <span className="text-xs text-muted tabular-nums">of {money(game.bankroll)}</span>
      </div>
      {broke ? (
        <button onClick={() => dispatch({ type: "resetBankroll" })} className="ml-auto min-h-12 rounded-xl bg-primary px-6 font-bold text-on-primary">
          Rebuy {money(state.settings.startingBankroll)}
        </button>
      ) : (
        <button
          onClick={() => dispatch({ type: "deal" })}
          disabled={!canDeal}
          className="ml-auto flex min-h-12 items-center gap-2 rounded-xl bg-primary px-7 font-bold text-on-primary hover:bg-primary-hover disabled:opacity-40"
        >
          {game.phase === "settled" ? "Next hand" : "Deal"} <Kbd>N</Kbd>
        </button>
      )}
    </div>
  );
}

function CountHUD() {
  const { state } = useTable();
  const shoe = state.game.shoe;
  const unseen = state.game.holeRevealed ? [] : state.game.dealer.slice(1, 2);
  const comp = composition(shoe, unseen);
  const tc = trueCount(shoe);
  const total = Object.values(comp).reduce((a, b) => a + b, 0);
  const tensShare = total ? comp["10"] / total : 0;
  return (
    <div className="rounded-lg bg-shade/30 px-3 py-2 ring-1 ring-fg/10" aria-label="Card counting training overlay">
      <div className="flex gap-3 tabular-nums">
        <span>RC <b className="text-fg">{shoe.runningCount >= 0 ? "+" : ""}{shoe.runningCount}</b></span>
        <span>TC <b className={tc >= 2 ? "text-good" : tc <= -2 ? "text-bad" : "text-fg"}>{tc >= 0 ? "+" : ""}{tc.toFixed(1)}</b></span>
        <span className="text-muted">{decksRemaining(shoe).toFixed(1)} decks left</span>
      </div>
      <div className="mt-1.5 flex items-end gap-[3px]" aria-label="Remaining cards by rank">
        {Object.entries(comp).map(([rank, n]) => {
          const expected = (rank === "10" ? 16 : 4) * (total / 52);
          const rel = expected ? n / expected : 1;
          return (
            <div key={rank} className="flex flex-col items-center gap-0.5" title={`${rank}: ${n} left (${rel >= 1 ? "+" : ""}${Math.round((rel - 1) * 100)}% vs normal)`}>
              <div className="w-3 rounded-sm bg-primary/60" style={{ height: `${Math.max(2, Math.min(24, rel * 12))}px`, background: rel > 1.1 ? "var(--color-good)" : rel < 0.9 ? "var(--color-bad)" : undefined }} />
              <span className="text-[9px] text-muted">{rank === "10" ? "T" : rank}</span>
            </div>
          );
        })}
      </div>
      <p className="mt-1 text-[10px] text-muted">Training aid: Hi-Lo, {Math.round(tensShare * 100)}% tens left</p>
    </div>
  );
}
