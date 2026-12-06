"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { COACH_MODES } from "@/session/types";
import { AccountButton } from "./account-button";
import { SettingsDialog } from "./settings-dialog";
import { SoundButton } from "./sound-button";
import { useTable } from "./table-provider";
import { cx, Segmented } from "./ui";

const NAV = [
  { href: "/", label: "Table" },
  { href: "/lab", label: "Scenario Lab" },
  { href: "/chart", label: "Chart" },
  { href: "/stats", label: "Stats" },
];

export function AppHeader() {
  const path = usePathname();
  const { state, dispatch } = useTable();
  const [open, setOpen] = useState(false);
  const coach = COACH_MODES.find((m) => m.id === state.settings.coach)!;

  return (
    <header className="sticky top-0 z-30 border-b border-fg/5 bg-bg/90 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-5 gap-y-2 px-4 py-2.5">
        <Link href="/" className="font-display display-italic text-2xl tracking-tight text-fg">
          Blackjack Edge
        </Link>
        <nav aria-label="Main" className="order-3 -mx-1 flex w-full gap-1 overflow-x-auto md:order-none md:w-auto">
          {NAV.map((n) => {
            const on = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-semibold transition-colors",
                  on ? "bg-fg/10 text-fg" : "text-muted hover:text-fg",
                )}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden lg:flex items-center gap-2" title={coach.blurb}>
            <span className="text-xs text-muted">Coach</span>
            <Segmented
              size="sm"
              label="Coach mode"
              value={state.settings.coach}
              onChange={(coach) => dispatch({ type: "settings", patch: { coach } })}
              options={COACH_MODES.map((m) => ({ value: m.id, label: m.name, title: m.blurb }))}
            />
          </div>
          <SoundButton />
          <button
            onClick={() => setOpen(true)}
            className="rounded-md px-3 py-1.5 text-sm font-semibold text-muted ring-1 ring-fg/10 hover:text-fg"
            aria-haspopup="dialog"
          >
            Settings
          </button>
          <AccountButton />
        </div>
      </div>
      <SettingsDialog open={open} onClose={() => setOpen(false)} />
    </header>
  );
}
