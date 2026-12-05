import type { PlayerAction } from "@/engine/game";
import type { ActionEVs } from "@/strategy/ev";
import { ACTION_NAMES, cx } from "./ui";

const ORDER: PlayerAction[] = ["hit", "stand", "double", "split", "surrender"];

/** Expected value per action, as diverging bars around zero. Best action highlighted. */
export function EVTable({ evs, best, chosen, compact }: { evs: ActionEVs; best: PlayerAction; chosen?: PlayerAction; compact?: boolean }) {
  const rows = ORDER.filter((a) => evs[a] !== undefined).map((a) => ({ a, v: evs[a]! }));
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.v)));
  return (
    <table className="w-full text-sm" aria-label="Expected value per action">
      <tbody>
        {rows.map(({ a, v }) => {
          const w = (Math.abs(v) / max) * 50;
          return (
            <tr key={a} className={cx(a === best && "text-good", a === chosen && a !== best && "text-bad")}>
              <th scope="row" className={cx("pr-2 text-left font-semibold whitespace-nowrap", compact ? "py-0.5" : "py-1")}>
                {ACTION_NAMES[a]}
                {a === best ? <span className="sr-only"> (best)</span> : null}
              </th>
              <td className="w-full px-1">
                <div className="relative h-2 rounded-full bg-white/5" aria-hidden>
                  <div className="absolute top-0 bottom-0 w-px bg-white/25 left-1/2" />
                  <div
                    className={cx("absolute top-0 bottom-0 rounded-full", a === best ? "bg-good" : a === chosen ? "bg-bad" : "bg-chalk-dim/60")}
                    style={v >= 0 ? { left: "50%", width: `${w}%` } : { right: "50%", width: `${w}%` }}
                  />
                </div>
              </td>
              <td className="pl-2 text-right tabular-nums whitespace-nowrap font-semibold">
                {v >= 0 ? "+" : "−"}
                {Math.abs(v).toFixed(3)}
              </td>
            </tr>
          );
        })}
      </tbody>
      <caption className="caption-bottom pt-1.5 text-left text-[11px] text-chalk-dim">
        Expected result per $1 bet, assuming best play afterwards (infinite-deck model).
      </caption>
    </table>
  );
}
