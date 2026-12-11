"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { betweenHands } from "@/engine/game";
import { RULE_PRESETS, rulesLabel, type Rules } from "@/engine/rules";
import { COACH_MODES } from "@/session/types";
import { AppearancePanel } from "./appearance-panel";
import { useTable } from "./table-provider";
import { cx, Segmented, Toggle } from "./ui";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="py-4 border-t border-fg/10 first:border-t-0">
      <h3 className="font-display text-lg text-fg mb-2">{title}</h3>
      {children}
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
      <span>
        <span className="block text-sm font-semibold text-fg">{label}</span>
        {hint ? <span className="block text-xs text-muted mt-0.5 max-w-[30ch]">{hint}</span> : null}
      </span>
      {children}
    </div>
  );
}

export function SettingsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { state, dispatch, syncStatus } = useTable();
  const { settings, game } = state;
  const r = settings.rules;
  const midHand = !betweenHands(game);
  const [tab, setTab] = useState<"table" | "appearance">("table");

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const setRules = (patch: Partial<Rules>) => dispatch({ type: "settings", patch: { rules: { ...r, ...patch } } });
  const activePreset = RULE_PRESETS.find((p) => JSON.stringify(p.rules) === JSON.stringify(r));

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      className="m-0 ml-auto h-dvh max-h-none w-full max-w-md bg-surface p-0 text-fg shadow-2xl"
      aria-label="Settings"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-fg/10 bg-surface px-5 py-3.5">
        <div className="flex flex-col gap-2">
          <h2 className="font-display text-2xl">Settings</h2>
          <Segmented
            size="sm"
            label="Settings section"
            value={tab}
            onChange={setTab}
            options={[
              { value: "table", label: "Table & coaching" },
              { value: "appearance", label: "Appearance" },
            ]}
          />
        </div>
        <button onClick={onClose} className="rounded-md px-2.5 py-1 text-sm ring-1 ring-fg/15 hover:bg-fg/5" aria-label="Close settings">
          Done
        </button>
      </div>

      {tab === "appearance" ? (
        <div className="px-5 pb-10">
          <AppearancePanel />
        </div>
      ) : (
        <div className="px-5 pb-10">
          <p className="pt-3 text-xs text-muted">
            {rulesLabel(r)}
            {midHand ? ". Changes apply from the next hand." : ""}
          </p>
          <Section title="Start from a casino">
            <div className="grid grid-cols-2 gap-2">
              {RULE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => dispatch({ type: "settings", patch: { rules: { ...p.rules } } })}
                  className={cx(
                    "rounded-lg px-3 py-2 text-left ring-1 transition-colors",
                    activePreset?.id === p.id ? "bg-primary/10 ring-primary/60" : "ring-fg/10 hover:ring-fg/30",
                  )}
                >
                  <span className="block text-sm font-semibold">{p.name}</span>
                  <span className="block text-[11px] text-muted leading-snug">{p.blurb}</span>
                </button>
              ))}
            </div>
          </Section>

          <Section title="Shoe">
            <Row label="Decks">
              <Segmented
                label="Decks"
                value={r.decks}
                onChange={(decks) => setRules({ decks })}
                options={([1, 2, 4, 6, 8] as const).map((d) => ({ value: d, label: d }))}
              />
            </Row>
            <Row label="Cut card" hint={`Reshuffle after ${Math.round(r.penetration * 100)}% of the shoe is dealt. Deeper is better for counters.`}>
              <input
                type="range"
                min={50}
                max={90}
                step={5}
                value={Math.round(r.penetration * 100)}
                onChange={(e) => setRules({ penetration: Number(e.target.value) / 100 })}
                className="w-40 accent-[var(--color-fg)]"
                aria-label="Penetration percent"
              />
            </Row>
            <Row label="Reshuffle now" hint="Starts a fresh shoe between hands.">
              <button
                disabled={midHand}
                onClick={() => dispatch({ type: "shuffle" })}
                className="rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ring-fg/15 hover:bg-fg/5 disabled:opacity-40"
              >
                Shuffle
              </button>
            </Row>
          </Section>

          <Section title="Dealer">
            <Toggle
              label="Dealer hits soft 17"
              hint="H17 costs the player about 0.2%."
              checked={r.dealerHitsSoft17}
              onChange={(v) => setRules({ dealerHitsSoft17: v })}
            />
            <Toggle
              label="Dealer peeks for blackjack"
              hint="Off = European no-hole-card: a dealer blackjack also takes your doubles and splits."
              checked={r.dealerPeeks}
              onChange={(v) => setRules({ dealerPeeks: v })}
            />
          </Section>

          <Section title="Your options">
            <Row label="Double down on">
              <Segmented
                label="Double down"
                size="sm"
                value={r.doubleOn}
                onChange={(doubleOn) => setRules({ doubleOn })}
                options={[
                  { value: "any", label: "Any two" },
                  { value: "9-11", label: "9–11" },
                  { value: "10-11", label: "10–11" },
                ]}
              />
            </Row>
            <Toggle label="Double after split" checked={r.doubleAfterSplit} onChange={(v) => setRules({ doubleAfterSplit: v })} />
            <Toggle label="Re-split aces" checked={r.resplitAces} onChange={(v) => setRules({ resplitAces: v })} />
            <Toggle label="Hit split aces" checked={r.hitSplitAces} onChange={(v) => setRules({ hitSplitAces: v })} />
            <Row label="Split up to">
              <Segmented
                label="Max hands"
                size="sm"
                value={r.maxHands}
                onChange={(maxHands) => setRules({ maxHands })}
                options={([2, 3, 4] as const).map((n) => ({ value: n, label: `${n} hands` }))}
              />
            </Row>
            <Row label="Surrender">
              <Segmented
                label="Surrender"
                size="sm"
                value={r.surrender}
                onChange={(surrender) => setRules({ surrender })}
                options={[
                  { value: "none", label: "None" },
                  { value: "late", label: "Late" },
                  { value: "early", label: "Early" },
                ]}
              />
            </Row>
          </Section>

          <Section title="Payouts">
            <Row
              label="Blackjack pays"
              hint={r.blackjackPayout !== 1.5 ? "Anything below 3:2 adds about 1.4% to the house edge. Walk away from these tables." : undefined}
            >
              <Segmented
                label="Blackjack payout"
                size="sm"
                value={r.blackjackPayout}
                onChange={(blackjackPayout) => setRules({ blackjackPayout })}
                options={[
                  { value: 1.5, label: "3:2" },
                  { value: 1.2, label: "6:5" },
                  { value: 1, label: "1:1" },
                ]}
              />
            </Row>
            <Toggle label="Insurance offered" checked={r.insurance} onChange={(v) => setRules({ insurance: v })} />
          </Section>

          <Section title="Coaching">
            <div className="grid gap-2" role="radiogroup" aria-label="Coach mode">
              {COACH_MODES.map((m) => (
                <button
                  key={m.id}
                  role="radio"
                  aria-checked={settings.coach === m.id}
                  onClick={() => dispatch({ type: "settings", patch: { coach: m.id } })}
                  className={cx(
                    "rounded-lg px-3 py-2 text-left ring-1",
                    settings.coach === m.id ? "bg-primary/10 ring-primary/60" : "ring-fg/10 hover:ring-fg/30",
                  )}
                >
                  <span className="block text-sm font-semibold">{m.name}</span>
                  <span className="block text-xs text-muted">{m.blurb}</span>
                </button>
              ))}
            </div>
            <Toggle label="Show hand totals" checked={settings.showTotals} onChange={(v) => dispatch({ type: "settings", patch: { showTotals: v } })} />
            <Toggle
              label="Card-counting overlay"
              hint="Training aid only: Hi-Lo running and true count, shoe composition, and index plays."
              checked={settings.showCount}
              onChange={(v) => dispatch({ type: "settings", patch: { showCount: v } })}
            />
            <Row label="Deal speed">
              <Segmented
                label="Deal speed"
                size="sm"
                value={settings.dealSpeed}
                onChange={(dealSpeed) => dispatch({ type: "settings", patch: { dealSpeed } })}
                options={[
                  { value: "slow", label: "Slow" },
                  { value: "normal", label: "Normal" },
                  { value: "fast", label: "Fast" },
                  { value: "instant", label: "Instant" },
                ]}
              />
            </Row>
          </Section>

          <Section title="Sound">
            <Toggle
              label="Sound effects"
              hint="Cards, chips, and a chime when a hand ends. Press M anywhere to mute."
              checked={!settings.sound.muted}
              onChange={(on) => dispatch({ type: "settings", patch: { sound: { ...settings.sound, muted: !on } } })}
            />
            <Row label="Volume">
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                aria-label="Volume"
                disabled={settings.sound.muted}
                value={Math.round(settings.sound.volume * 100)}
                onChange={(e) => dispatch({ type: "settings", patch: { sound: { ...settings.sound, volume: Number(e.target.value) / 100 } } })}
                className="w-44 accent-primary disabled:opacity-40"
              />
            </Row>
          </Section>

          <Section title="Bankroll">
            <Row label="Starting bankroll">
              <Segmented
                label="Starting bankroll"
                size="sm"
                value={settings.startingBankroll}
                onChange={(startingBankroll) => dispatch({ type: "settings", patch: { startingBankroll } })}
                options={[500, 1000, 5000, 10000].map((v) => ({ value: v, label: `$${v.toLocaleString()}` }))}
              />
            </Row>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                disabled={midHand}
                onClick={() => dispatch({ type: "resetBankroll" })}
                className="rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ring-fg/15 hover:bg-fg/5 disabled:opacity-40"
              >
                Reset bankroll
              </button>
              <button
                onClick={() => {
                  const synced = syncStatus !== "off";
                  const where = synced ? "from your account on every device" : "on this device";
                  if (confirm(`Clear all decision history and stats ${where}?`)) dispatch({ type: "resetSession", synced });
                }}
                className="rounded-md px-3 py-1.5 text-sm font-semibold text-bad ring-1 ring-bad/40 hover:bg-bad/10"
              >
                Clear stats
              </button>
            </div>
          </Section>
        </div>
      )}
    </dialog>
  );
}
