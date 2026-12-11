"use client";

import { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState, type Dispatch, type ReactNode } from "react";
import type { AuthConfig } from "@/lib/auth-config";
import { SPEED_MS } from "@/session/deal-timing";
import { mergeSessions } from "@/session/stats";
import { betweenHands } from "@/engine/game";
import { DEFAULT_SETTINGS, initTable, randomSeed, tableReducer, type Settings, type SoundSettings, type TableAction, type TableState } from "@/session/table-store";
import { EMPTY_SESSION, type SessionData } from "@/session/types";
import { soundCues } from "@/sound/cues";
import { sound } from "@/sound/engine";
import { applyAppearance, DEFAULT_APPEARANCE, parseAppearance } from "@/theme/appearance";

interface Ctx {
  state: TableState;
  dispatch: Dispatch<TableAction>;
  ready: boolean;
  auth: AuthConfig;
  syncStatus: "off" | "syncing" | "synced" | "error";
  setSyncStatus: (s: Ctx["syncStatus"]) => void;
}

const TableContext = createContext<Ctx | null>(null);

const KEY = { settings: "bj:settings:v1", session: "bj:session:v1", bankroll: "bj:bankroll:v1" };

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function parseSound(x: Partial<SoundSettings> | undefined): SoundSettings {
  const d = DEFAULT_SETTINGS.sound;
  return {
    muted: typeof x?.muted === "boolean" ? x.muted : d.muted,
    volume: typeof x?.volume === "number" && x.volume >= 0 && x.volume <= 1 ? x.volume : d.volume,
  };
}

/**
 * Plays the sounds for each change at the table. Every hand you play goes through this store
 * (table, drills, Scenario Lab), while Lab simulations never do, so they stay silent.
 */
function useTableSounds(state: TableState, ready: boolean) {
  const { muted, volume } = state.settings.sound;
  useEffect(() => sound.setLevel(volume, muted), [volume, muted]);

  useEffect(() => {
    if (!ready) return;
    sound.preload();
    const unlock = () => sound.unlock();
    window.addEventListener("pointerdown", unlock, { capture: true });
    window.addEventListener("keydown", unlock, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", unlock, { capture: true });
      window.removeEventListener("keydown", unlock, { capture: true });
    };
  }, [ready]);

  const prev = useRef<{ game: TableState["game"]; bet: number } | null>(null);
  const ms = SPEED_MS[state.settings.dealSpeed];
  useEffect(() => {
    if (!ready) return;
    const next = { game: state.game, bet: state.bet };
    if (prev.current) sound.play(soundCues(prev.current, next, ms));
    prev.current = next;
  }, [ready, state.game, state.bet, ms]);
}

export function TableProvider({ children, auth }: { children: ReactNode; auth: AuthConfig }) {
  const [state, dispatch] = useReducer(tableReducer, 1, initTable);
  const ready = state.hydrated;
  const [syncStatus, setSyncStatus] = useState<Ctx["syncStatus"]>("off");

  useEffect(() => {
    const stored = read<Partial<Settings>>(KEY.settings, {});
    const settings: Settings = {
      ...DEFAULT_SETTINGS,
      ...stored,
      rules: { ...DEFAULT_SETTINGS.rules, ...stored.rules },
      appearance: parseAppearance(stored.appearance) ?? DEFAULT_APPEARANCE,
      sound: parseSound(stored.sound),
    };
    const session = read<SessionData>(KEY.session, EMPTY_SESSION);
    const bankroll = read<number>(KEY.bankroll, settings.startingBankroll);
    dispatch({ type: "hydrate", settings, session, bankroll: bankroll > 0 ? bankroll : settings.startingBankroll, seed: randomSeed() });
  }, []);

  // Apply the theme to <html>, and follow the OS light/dark setting while it's on "system".
  const appearance = state.settings.appearance;
  useEffect(() => {
    if (!ready) return;
    const mq = matchMedia("(prefers-color-scheme: light)");
    const apply = () => applyAppearance(document.documentElement, appearance, mq.matches);
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [ready, appearance]);

  useTableSounds(state, ready);

  // Persist (debounced) — only between hands for the bankroll so a reload can't dodge a loss mid-hand.
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const between = betweenHands(state.game);
  useEffect(() => {
    if (!ready) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      localStorage.setItem(KEY.settings, JSON.stringify(state.settings));
      localStorage.setItem(KEY.session, JSON.stringify(state.session));
      if (between) localStorage.setItem(KEY.bankroll, JSON.stringify(state.game.bankroll));
    }, 250);
  }, [ready, state.settings, state.session, state.game.bankroll, between]);

  const value = useMemo(() => ({ state, dispatch, ready, auth, syncStatus, setSyncStatus }), [state, ready, auth, syncStatus]);
  return (
    <TableContext.Provider value={value}>
      {children}
      {auth.enabled && ready ? <CloudSync /> : null}
    </TableContext.Provider>
  );
}

export function useTable() {
  const c = useContext(TableContext);
  if (!c) throw new Error("useTable must be used inside <TableProvider>");
  return c;
}

/** Signed-in players: merge local + cloud on sign-in, then push changes every few seconds. */
function CloudSync() {
  const { state, dispatch, setSyncStatus } = useTable();
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    import("@/lib/auth-client").then(({ authClient }) =>
      authClient.getSession().then((r) => alive && setUserId(r.data?.user.id ?? null)),
    );
    return () => {
      alive = false;
    };
  }, []);

  const merged = useRef(false);
  const latest = useRef<SessionData>(state.session);
  useEffect(() => {
    latest.current = { ...state.session, appearance: state.settings.appearance };
  }, [state.session, state.settings.appearance]);

  useEffect(() => {
    if (!userId || merged.current) return;
    merged.current = true;
    setSyncStatus("syncing");
    fetch("/api/stats", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(latest.current) })
      .then((r) => (r.ok ? (r.json() as Promise<SessionData>) : Promise.reject(r.status)))
      .then((server) => {
        const both = mergeSessions(latest.current, server);
        dispatch({ type: "replaceSession", session: both });
        const remote = parseAppearance(both.appearance);
        if (remote && remote.updatedAt > (latest.current.appearance?.updatedAt ?? 0)) dispatch({ type: "settings", patch: { appearance: remote } });
        setSyncStatus("synced");
      })
      .catch(() => setSyncStatus("error"));
  }, [userId, dispatch, setSyncStatus]);

  useEffect(() => {
    if (!userId || !merged.current) return;
    const t = setTimeout(() => {
      setSyncStatus("syncing");
      fetch("/api/stats", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(latest.current) })
        .then((r) => setSyncStatus(r.ok ? "synced" : "error"))
        .catch(() => setSyncStatus("error"));
    }, 4000);
    return () => clearTimeout(t);
  }, [userId, state.session.updatedAt, state.settings.appearance.updatedAt, setSyncStatus]);

  return null;
}
