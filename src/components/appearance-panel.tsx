"use client";

import type { ReactNode } from "react";
import { ACCENTS, CARD_BACKS, DEFAULT_APPEARANCE, TABLE_COLORS, THEMES, themeInfo, type Appearance } from "@/theme/appearance";
import { useTable } from "./table-provider";
import { cx, Segmented } from "./ui";

function Group({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="py-4 border-t border-fg/10 first:border-t-0">
      <h3 className="font-display text-lg mb-0.5">{title}</h3>
      {note ? <p className="mb-2.5 text-xs text-muted">{note}</p> : <div className="mb-2" />}
      {children}
    </section>
  );
}

/** A round swatch used for table colors and accents. "Theme default" is always first. */
function Swatches<T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { id: T; name: string; render: ReactNode }[] }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button
            key={o.id}
            role="radio"
            aria-checked={on}
            title={o.name}
            onClick={() => onChange(o.id)}
            className={cx("flex flex-col items-center gap-1 rounded-lg p-1.5 text-[11px] ring-1 transition-colors", on ? "bg-primary/10 ring-primary/70 text-fg" : "ring-transparent text-muted hover:text-fg hover:ring-fg/20")}
          >
            {o.render}
            <span className="max-w-16 truncate">{o.name}</span>
          </button>
        );
      })}
    </div>
  );
}

const dot = (bg: string) => <span className="block h-8 w-8 rounded-full ring-1 ring-fg/15" style={{ background: bg }} />;

/** A tiny rendering of a theme: page, panel, felt and a card back. */
function ThemePreview({ id }: { id: (typeof THEMES)[number]["id"] }) {
  const t = themeInfo(id);
  const felt = TABLE_COLORS.find((c) => c.id === t.defaults.table)!.swatch;
  return (
    <span className="relative block h-20 overflow-hidden rounded-md" style={{ background: t.preview.bg }} aria-hidden>
      <span className="absolute inset-x-2 top-2 h-1.5 w-10 rounded-full" style={{ background: t.preview.fg, opacity: 0.8 }} />
      <span
        className="absolute left-2 right-12 top-6 bottom-2 rounded-lg"
        style={{
          background: felt,
          boxShadow: id === "classic" ? "inset 0 0 0 3px #3a1f1a" : id === "orbit" ? "0 0 12px -2px #b7a3ff, inset 0 0 0 1px #b7a3ff66" : "inset 0 0 0 1px #ffffff14",
        }}
      />
      <span className="absolute bottom-3 left-6">
        <span className="card card-back block" data-back={t.defaults.back} style={{ ["--card-w" as string]: "18px" }} />
      </span>
      <span className="absolute right-2 top-6 bottom-2 w-8 rounded-md" style={{ background: t.preview.surface }} />
    </span>
  );
}

export function AppearancePanel() {
  const { state, dispatch, auth, syncStatus } = useTable();
  const a = state.settings.appearance;
  const theme = themeInfo(a.theme);
  const set = (patch: Partial<Appearance>) => dispatch({ type: "appearance", patch });
  const customized = a.table !== "auto" || a.back !== "auto" || a.accent !== "auto";

  return (
    <div>
      <Group title="Theme">
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
          {THEMES.map((t) => {
            const on = t.id === a.theme;
            return (
              <button
                key={t.id}
                role="radio"
                aria-checked={on}
                onClick={() => set({ theme: t.id })}
                className={cx("rounded-lg p-1.5 text-left ring-1 transition-colors", on ? "bg-primary/10 ring-primary/70" : "ring-fg/10 hover:ring-fg/30")}
              >
                <ThemePreview id={t.id} />
                <span className="mt-1.5 block px-0.5 text-sm font-semibold">{t.name}</span>
                <span className="block px-0.5 text-[11px] leading-snug text-muted">{t.blurb}</span>
              </button>
            );
          })}
        </div>
        {theme.hasLight ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">Brightness</span>
            <Segmented
              size="sm"
              label="Brightness"
              value={a.mode}
              onChange={(mode) => set({ mode })}
              options={[
                { value: "system", label: "Match device" },
                { value: "light", label: "Light" },
                { value: "dark", label: "Dark" },
              ]}
            />
          </div>
        ) : (
          <p className="mt-3 text-xs text-muted">{theme.name} is dark only. Studio has a light version.</p>
        )}
      </Group>

      <Group title="Table" note="The cloth the cards are dealt on.">
        <Swatches
          label="Table color"
          value={a.table}
          onChange={(table) => set({ table })}
          options={[
            { id: "auto" as const, name: "Default", render: dot(`conic-gradient(${TABLE_COLORS.find((c) => c.id === theme.defaults.table)!.swatch} 0 50%, transparent 50%)`) },
            ...TABLE_COLORS.map((c) => ({ id: c.id, name: c.name, render: dot(c.swatch) })),
          ]}
        />
      </Group>

      <Group title="Card backs">
        <Swatches
          label="Card back"
          value={a.back}
          onChange={(back) => set({ back })}
          options={[
            { id: "auto" as const, name: "Default", render: <span className="card card-back block" data-back={theme.defaults.back} style={{ ["--card-w" as string]: "30px" }} /> },
            ...CARD_BACKS.map((b) => ({ id: b.id, name: b.name, render: <span className="card card-back block" data-back={b.id} style={{ ["--card-w" as string]: "30px" }} /> })),
          ]}
        />
      </Group>

      <Group title="Accent" note="Used for hints, focus rings and the Guided-mode highlight.">
        <Swatches
          label="Accent color"
          value={a.accent}
          onChange={(accent) => set({ accent })}
          options={[
            { id: "auto" as const, name: "Default", render: dot(`conic-gradient(${ACCENTS.find((c) => c.id === theme.defaults.accent)!.swatch} 0 50%, transparent 50%)`) },
            ...ACCENTS.map((c) => ({ id: c.id, name: c.name, render: dot(c.swatch) })),
          ]}
        />
      </Group>

      <div className="flex flex-wrap items-center gap-2 border-t border-fg/10 pt-4">
        <button
          disabled={!customized}
          onClick={() => set({ table: "auto", back: "auto", accent: "auto" })}
          className="rounded-md px-3 py-1.5 text-sm font-semibold ring-1 ring-fg/15 hover:bg-fg/5 disabled:opacity-40"
          title={customized ? undefined : "Already using the theme’s own table, card back and accent."}
        >
          Use theme defaults
        </button>
        <button
          disabled={JSON.stringify({ ...a, updatedAt: 0 }) === JSON.stringify(DEFAULT_APPEARANCE)}
          onClick={() => set({ ...DEFAULT_APPEARANCE })}
          className="rounded-md px-3 py-1.5 text-sm font-semibold text-muted hover:text-fg disabled:opacity-40"
        >
          Reset appearance
        </button>
        <p className="w-full text-xs text-muted">
          {syncStatus !== "off" ? "Synced to your account." : auth.enabled ? "Saved on this device. Sign in to keep it on every device." : "Saved on this device."}
        </p>
      </div>
    </div>
  );
}
