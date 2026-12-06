import type { GameState } from "@/engine/game";
import type { DealSpeed } from "./table-store";

/** One deal step in milliseconds for each speed setting. */
export const SPEED_MS: Record<DealSpeed, number> = { slow: 450, normal: 260, fast: 130, instant: 0 };

/**
 * When each card lands and when the result shows, in ms after the state changes.
 * The table animates with these delays and the sounds are scheduled from them, so the two stay in step.
 */
export function dealTiming(game: GameState, ms: number) {
  const firstDeal = game.hands.length === 1 && game.hands[0].cards.length === 2 && game.dealer.length === 2;
  // Real dealing order: player, dealer up, player, dealer hole.
  const dealDelay = (order: number) => (firstDeal ? order * ms * 0.7 : 0);
  const dealer = game.dealer.map((_, i) => (i < 2 ? dealDelay(i * 2 + 1) : ms * 0.6 + (i - 2) * ms * 1.1));
  const player = (handIndex: number) =>
    game.hands[handIndex]?.cards.map((_, j) => (handIndex === 0 && game.hands.length === 1 ? dealDelay(j * 2) : 0)) ?? [];
  // The result shows once the dealer's last card (or the hole-card flip) has landed.
  const result = game.phase === "settled" ? Math.max(0, ...dealer) + ms * 0.6 + 80 : 0;
  return { dealer, player, result };
}
