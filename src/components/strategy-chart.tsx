"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Rank } from "@/engine/cards";
import { rulesLabel } from "@/engine/rules";
import { chartCode, handLabel } from "@/strategy/advisor";
import { cellAccuracy } from "@/session/stats";
import { UPCARDS } from "@/session/drills";
import { exampleCards } from "./scenario-lab";
import { useTable } from "./table-provider";
import { cx, Toggle } from "./ui";

type Cell = "H" | "S" | "D" | "Ds" | "P" | "R" | "Rs" | "Rp";

const STYLE: Record<Cell, string> = {
  H: "bg-(--chart-h) text-(--chart-h-ink) ring-1 ring-inset ring-fg/10",
  S: "bg-(--chart-s) text-(--chart-s-ink)",
  D: "bg-(--chart-d) text-(--chart-d-ink)",
  Ds: "bg-(--chart-ds) text-(--chart-ds-ink)",
  P: "bg-(--chart-p) text-(--chart-p-ink)",
  R: "bg-(--chart-r) text-(--chart-r-ink)",
  Rs: "bg-(--chart-rs) text-(--chart-rs-ink)",
  Rp: "bg-(--chart-rs) text-(--chart-rs-ink)",
};

const LEGEND: [Cell, string][] = [
  ["H", "Hit"],
  ["S", "Stand"],
  ["D", "Double, else hit"],
  ["Ds", "Double, else stand"],
  ["P", "Split"],
  ["R", "Surrender, else hit"],
  ["Rs", "Surrender, else stand"],
  ["Rp", "Surrender, else split"],
];

export function StrategyChart() {
  const { state } = useTable();
  const rules = state.settings.rules;
  const [mine, setMine] = useState(true);
  const acc = useMemo(() => cellAccuracy(state.session), [state.session]);

  const cell = (cards: Rank[], up: Rank): Cell => {
    const two = cards.length === 2;
    const { code } = chartCode({ cards, dealerUp: up, rules, canDouble: two, canSplit: true, canSurrender: two && rules.surrender !== "none" });
    if (code === "Dh") return "D";
    if (code === "Rh") return "R";
    return code as Cell;
  };

  const rows: { title: string; caption: string; rows: { label: string; cards: Rank[] }[] }[] = [
    {
      title: "Hard totals",
      caption: "No ace, or an ace that has to count as 1.",
      rows: [
        { label: "5–7", cards: exampleCards("hard", 7) },
        ...Array.from({ length: 10 }, (_, i) => ({ label: String(i + 8), cards: exampleCards("hard", i + 8) })),
        { label: "18+", cards: ["10", "8"] as Rank[] },
      ],
    },
    {
      title: "Soft totals",
      caption: "An ace counted as 11.",
      rows: Array.from({ length: 8 }, (_, i) => ({ label: `A,${i + 2}`, cards: exampleCards("soft", i + 13) })),
    },
    {
      title: "Pairs",
      caption: "Your first two cards match.",
      rows: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((v) => ({ label: v === 11 ? "A,A" : `${v},${v}`, cards: exampleCards("pair", v) })),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1200px] p-4 lg:p-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl">Basic strategy chart</h1>
          <p className="mt-1 text-muted">
            Built for your table: <b className="text-fg">{rulesLabel(rules)}</b>. Click any cell to open it in the Scenario Lab.
          </p>
        </div>
        <div className="w-72 rounded-lg bg-surface px-3 ring-1 ring-fg/8">
          <Toggle label="Overlay my accuracy" hint="Coral dot: you've missed it. Mint dot: you've always played it right." checked={mine} onChange={setMine} />
        </div>
      </div>

      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs" aria-label="Legend">
        {LEGEND.filter(([c]) => rules.surrender !== "none" || !c.startsWith("R")).map(([c, t]) => (
          <li key={c} className="flex items-center gap-1.5">
            <span className={cx("grid h-5 w-7 place-items-center rounded text-[11px] font-bold", STYLE[c])}>{c}</span>
            {t}
          </li>
        ))}
      </ul>

      <div className="mt-5 grid gap-6 xl:grid-cols-3">
        {rows.map((t) => (
          <section key={t.title} className="min-w-0">
            <h2 className="font-display text-2xl">{t.title}</h2>
            <p className="mb-2 text-xs text-muted">{t.caption}</p>
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-[3px] text-center text-xs">
                <thead>
                  <tr>
                    <th className="w-10 text-left font-normal text-muted" scope="col">
                      <span className="sr-only">Your hand</span>
                    </th>
                    {UPCARDS.map((u) => (
                      <th key={u} scope="col" className="font-card text-sm font-bold">
                        {u}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.rows.map((r) => (
                    <tr key={r.label}>
                      <th scope="row" className="pr-1 text-left font-card text-sm font-bold whitespace-nowrap">
                        {r.label}
                      </th>
                      {UPCARDS.map((u) => {
                        const c = cell(r.cards, u);
                        const a = acc.get(handLabel(r.cards, u));
                        const missed = a && a.correct < a.seen;
                        return (
                          <td key={u} className="p-0">
                            <Link
                              href={`/lab?cards=${r.cards.join(",")}&up=${u}`}
                              className={cx("relative grid h-7 min-w-7 place-items-center rounded font-bold transition-transform hover:scale-110 hover:z-10", STYLE[c])}
                              title={`${handLabel(r.cards, u)}: ${LEGEND.find(([x]) => x === c)![1]}${a ? `. You: ${a.correct}/${a.seen} correct` : ""}`}
                            >
                              {c}
                              {mine && a ? (
                                <span role="img" className={cx("absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-bg", missed ? "bg-bad" : "bg-good")} aria-label={missed ? "You've missed this" : "Always correct"} />
                              ) : null}
                            </Link>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
      <p className="mt-6 max-w-[70ch] text-xs text-muted leading-relaxed">
        Hands of three or more cards follow the same totals, except that you can no longer double or surrender (use the fallback play). Charts follow standard total-dependent basic strategy for {rules.decks === 1 ? "single deck" : rules.decks === 2 ? "double deck" : "4–8 decks"}.
      </p>
    </div>
  );
}
