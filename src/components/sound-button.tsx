"use client";

import { useEffect } from "react";
import { useTable } from "./table-provider";

/** Speaker button in the header; M toggles it from anywhere except text fields and open dialogs. */
export function SoundButton() {
  const { state, dispatch } = useTable();
  const { muted, volume } = state.settings.sound;
  const silent = muted || volume === 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key.toLowerCase() !== "m") return;
      if (e.target instanceof Element && e.target.closest("input, textarea, select, dialog[open]")) return;
      dispatch({ type: "settings", patch: { sound: { volume: volume || 0.7, muted: !silent } } });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [dispatch, silent, volume]);

  return (
    <button
      onClick={() => dispatch({ type: "settings", patch: { sound: { volume: volume || 0.7, muted: !silent } } })}
      aria-pressed={!silent}
      aria-label={silent ? "Turn sound on (M)" : "Mute sound (M)"}
      title={silent ? "Turn sound on (M)" : "Mute sound (M)"}
      className="grid h-8 w-8 place-items-center rounded-md text-muted ring-1 ring-fg/10 hover:text-fg"
    >
      <svg viewBox="0 0 20 20" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M3.5 7.5h2.8L10 4.5v11l-3.7-3H3.5z" fill="currentColor" stroke="none" />
        {silent ? (
          <path d="M13 8l4 4M17 8l-4 4" />
        ) : (
          <>
            <path d="M12.8 7.6a3.4 3.4 0 0 1 0 4.8" />
            <path d="M15 5.5a6.4 6.4 0 0 1 0 9" />
          </>
        )}
      </svg>
    </button>
  );
}
