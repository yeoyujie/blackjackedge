/**
 * Appearance: a theme plus a few knobs. Everything visual is driven by data attributes on <html>
 * (data-theme, data-scheme, data-table, data-back, data-accent); globals.css maps them to tokens.
 */

export type ThemeId = "studio" | "classic" | "orbit";
export type Mode = "system" | "light" | "dark";
export type TableColor = "auto" | "green" | "blue" | "crimson" | "graphite" | "nebula";
export type CardBack = "auto" | "lattice" | "navy" | "minimal" | "holo";
export type Accent = "auto" | "blue" | "violet" | "amber" | "rose" | "teal";

export interface Appearance {
  theme: ThemeId;
  /** Only Studio has a light variant; the other themes are always dark. */
  mode: Mode;
  table: TableColor;
  back: CardBack;
  accent: Accent;
  /** Last change, so cloud sync can keep the newer choice. */
  updatedAt: number;
}

export const DEFAULT_APPEARANCE: Appearance = { theme: "studio", mode: "system", table: "auto", back: "auto", accent: "auto", updatedAt: 0 };

interface ThemeInfo {
  id: ThemeId;
  name: string;
  blurb: string;
  hasLight: boolean;
  defaults: { table: Exclude<TableColor, "auto">; back: Exclude<CardBack, "auto">; accent: Exclude<Accent, "auto"> };
  /** Colors for the little preview in the picker. */
  preview: { bg: string; surface: string; fg: string };
}

export const THEMES: ThemeInfo[] = [
  {
    id: "studio",
    name: "Studio",
    blurb: "Clean and modern, with a felt table.",
    hasLight: true,
    defaults: { table: "green", back: "minimal", accent: "blue" },
    preview: { bg: "#0e1013", surface: "#1e2229", fg: "#eceef1" },
  },
  {
    id: "classic",
    name: "Classic",
    blurb: "Casino baize, leather rail, serif print.",
    hasLight: false,
    defaults: { table: "green", back: "lattice", accent: "blue" },
    preview: { bg: "#08291f", surface: "#163a2f", fg: "#e8e2c8" },
  },
  {
    id: "orbit",
    name: "Orbit",
    blurb: "Deep space, a nebula table and holo cards.",
    hasLight: false,
    defaults: { table: "nebula", back: "holo", accent: "violet" },
    preview: { bg: "#060a1c", surface: "#141d42", fg: "#e4e8ff" },
  },
];

export const TABLE_COLORS: { id: Exclude<TableColor, "auto">; name: string; swatch: string }[] = [
  { id: "green", name: "Green felt", swatch: "#0f4d3a" },
  { id: "blue", name: "Blue felt", swatch: "#134468" },
  { id: "crimson", name: "Crimson felt", swatch: "#5c1824" },
  { id: "graphite", name: "Graphite", swatch: "#2a2e34" },
  { id: "nebula", name: "Nebula", swatch: "#2b2264" },
];

export const CARD_BACKS: { id: Exclude<CardBack, "auto">; name: string }[] = [
  { id: "lattice", name: "Red lattice" },
  { id: "navy", name: "Navy lattice" },
  { id: "minimal", name: "Minimal" },
  { id: "holo", name: "Holographic" },
];

export const ACCENTS: { id: Exclude<Accent, "auto">; name: string; swatch: string }[] = [
  { id: "blue", name: "Blue", swatch: "#8ab4ff" },
  { id: "violet", name: "Violet", swatch: "#b7a3ff" },
  { id: "teal", name: "Teal", swatch: "#6fd6d0" },
  { id: "amber", name: "Amber", swatch: "#f5c46b" },
  { id: "rose", name: "Rose", swatch: "#ff9ec4" },
];

export const themeInfo = (id: ThemeId) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** What the knobs actually resolve to once "auto" is replaced by the theme's own default. */
export function resolveAppearance(a: Appearance, systemPrefersLight: boolean) {
  const t = themeInfo(a.theme);
  const light = t.hasLight && (a.mode === "light" || (a.mode === "system" && systemPrefersLight));
  return {
    theme: t.id,
    scheme: light ? "light" : "dark",
    table: a.table === "auto" ? t.defaults.table : a.table,
    back: a.back === "auto" ? t.defaults.back : a.back,
    accent: a.accent === "auto" ? t.defaults.accent : a.accent,
  } as const;
}

export function applyAppearance(el: HTMLElement, a: Appearance, systemPrefersLight: boolean) {
  const r = resolveAppearance(a, systemPrefersLight);
  el.dataset.theme = r.theme;
  el.dataset.scheme = r.scheme;
  el.dataset.table = r.table;
  el.dataset.back = r.back;
  el.dataset.accent = r.accent;
  el.style.colorScheme = r.scheme;
}

/** Sanitizes anything read from storage or the network. */
export function parseAppearance(x: unknown): Appearance | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(v as T) ? (v as T) : fallback);
  return {
    theme: pick(o.theme, THEMES.map((t) => t.id), DEFAULT_APPEARANCE.theme),
    mode: pick(o.mode, ["system", "light", "dark"] as const, "system"),
    table: pick(o.table, ["auto", ...TABLE_COLORS.map((t) => t.id)], "auto"),
    back: pick(o.back, ["auto", ...CARD_BACKS.map((t) => t.id)], "auto"),
    accent: pick(o.accent, ["auto", ...ACCENTS.map((t) => t.id)], "auto"),
    updatedAt: typeof o.updatedAt === "number" ? o.updatedAt : 0,
  };
}

/**
 * Runs before first paint so a returning player never sees the default theme flash.
 * Built from the same functions as the app, serialized into an inline script.
 */
export const NO_FLASH_SCRIPT = `(function(){try{
var THEMES=${JSON.stringify(THEMES.map((t) => ({ id: t.id, hasLight: t.hasLight, defaults: t.defaults })))};
var s=JSON.parse(localStorage.getItem("bj:settings:v1")||"{}").appearance||{};
var t=THEMES.filter(function(x){return x.id===s.theme})[0]||THEMES[0];
var m=s.mode||"system";
var light=t.hasLight&&(m==="light"||(m==="system"&&matchMedia("(prefers-color-scheme: light)").matches));
var d=document.documentElement;
d.dataset.theme=t.id;d.dataset.scheme=light?"light":"dark";
d.dataset.table=!s.table||s.table==="auto"?t.defaults.table:s.table;
d.dataset.back=!s.back||s.back==="auto"?t.defaults.back:s.back;
d.dataset.accent=!s.accent||s.accent==="auto"?t.defaults.accent:s.accent;
d.style.colorScheme=light?"light":"dark";
}catch(e){}})();`;
