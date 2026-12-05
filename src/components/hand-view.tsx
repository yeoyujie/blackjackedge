import type { Card } from "@/engine/cards";
import type { HandResult, PlayerHand } from "@/engine/game";
import { formatTotal, handTotal } from "@/engine/hand";
import { PlayingCard } from "./playing-card";
import { cx, signedMoney } from "./ui";

const RESULT: Record<HandResult, { text: string; tone: string }> = {
  blackjack: { text: "Blackjack", tone: "bg-good text-felt-deep" },
  win: { text: "Win", tone: "bg-good text-felt-deep" },
  push: { text: "Push", tone: "bg-chalk text-felt-deep" },
  lose: { text: "Lose", tone: "bg-black/50 text-chalk" },
  bust: { text: "Bust", tone: "bg-black/50 text-bad" },
  surrender: { text: "Surrendered", tone: "bg-black/50 text-chalk" },
};

export function CardFan({ cards, delays, hiddenIndex, flipIndex }: { cards: Card[]; delays: number[]; hiddenIndex?: number; flipIndex?: number }) {
  return (
    <div className="flex" style={{ perspective: "800px" }}>
      {cards.map((c, i) => (
        <div key={i === hiddenIndex ? `h${c.id}` : c.id} style={{ marginLeft: i === 0 ? 0 : "calc(var(--card-w) * -0.55)" }}>
          <PlayingCard card={c} faceDown={i === hiddenIndex} flip={i === flipIndex} delayMs={delays[i] ?? 0} />
        </div>
      ))}
    </div>
  );
}

export function TotalBadge({ cards, show, className }: { cards: Card[]; show: boolean; className?: string }) {
  if (!show || cards.length === 0) return null;
  const t = handTotal(cards);
  const natural = cards.length === 2 && t.total === 21;
  return (
    <span className={cx("rounded-full bg-black/45 px-2.5 py-0.5 text-sm font-bold tabular-nums ring-1 ring-white/10", t.total > 21 && "text-bad", className)}>
      {natural ? "BJ" : formatTotal(t)}
    </span>
  );
}

export function PlayerHandView({
  hand,
  active,
  showTotal,
  delays,
  resultDelay,
  multi,
}: {
  hand: PlayerHand;
  active: boolean;
  showTotal: boolean;
  delays: number[];
  resultDelay: number;
  multi: boolean;
}) {
  return (
    <div
      className={cx(
        "relative flex flex-col items-center gap-2 rounded-2xl px-3 pt-3 pb-2 transition-[background,box-shadow]",
        active && multi && "bg-white/6 ring-1 ring-chalk/40",
      )}
      aria-current={active ? "true" : undefined}
    >
      <CardFan cards={hand.cards} delays={delays} />
      <div className="flex items-center gap-2">
        <TotalBadge cards={hand.cards} show={showTotal} />
        <span className="rounded-full bg-chalk/10 px-2 py-0.5 text-xs font-semibold tabular-nums text-chalk" title="Bet on this hand">
          ${hand.bet}
          {hand.doubled ? " ×2" : ""}
        </span>
      </div>
      {hand.result ? (
        <span
          className={cx("pop absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full px-3 py-0.5 text-sm font-bold shadow-lg", RESULT[hand.result].tone)}
          style={{ animationDelay: `${resultDelay}ms` }}
        >
          {RESULT[hand.result].text} {hand.net !== undefined && hand.net !== 0 ? signedMoney(hand.net) : ""}
        </span>
      ) : null}
    </div>
  );
}
