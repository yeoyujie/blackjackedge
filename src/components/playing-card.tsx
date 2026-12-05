import type { Card } from "@/engine/cards";
import { cx } from "./ui";

const SUIT: Record<Card["suit"], string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
const SUIT_NAME: Record<Card["suit"], string> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs" };
const RANK_NAME: Record<string, string> = { A: "Ace", J: "Jack", Q: "Queen", K: "King" };

export function PlayingCard({ card, faceDown, delayMs = 0, flip, small }: { card: Card; faceDown?: boolean; delayMs?: number; flip?: boolean; small?: boolean }) {
  const style = { animationDelay: `${delayMs}ms`, ...(small ? { ["--card-w" as string]: "44px" } : {}) };
  if (faceDown)
    return <div className="card card-back deal-in" style={style} role="img" aria-label="Face-down card" />;
  const red = card.suit === "H" || card.suit === "D";
  const s = SUIT[card.suit];
  return (
    <div
      className={cx("card", flip ? "flip-in" : "deal-in")}
      data-red={red}
      style={style}
      role="img"
      aria-label={`${RANK_NAME[card.rank] ?? card.rank} of ${SUIT_NAME[card.suit]}`}
    >
      <span className="absolute left-[8%] top-[5%] flex flex-col items-center leading-none font-display font-bold" style={{ fontSize: "calc(var(--card-w) * 0.24)" }}>
        {card.rank}
        <span style={{ fontSize: "calc(var(--card-w) * 0.2)" }}>{s}</span>
      </span>
      <span className="absolute inset-0 grid place-items-center" style={{ fontSize: "calc(var(--card-w) * 0.5)" }} aria-hidden>
        {s}
      </span>
      <span className="absolute right-[8%] bottom-[5%] flex rotate-180 flex-col items-center leading-none font-display font-bold" style={{ fontSize: "calc(var(--card-w) * 0.24)" }} aria-hidden>
        {card.rank}
        <span style={{ fontSize: "calc(var(--card-w) * 0.2)" }}>{s}</span>
      </span>
    </div>
  );
}
