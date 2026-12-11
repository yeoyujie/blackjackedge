import { cardValue, type Card, type Rank } from "./cards";
import { handTotal, isNatural, isPair, type HandTotal } from "./hand";
import type { Rules } from "./rules";
import { buildShoe, cutCardReached, draw, drawRank, revealCard, type Shoe } from "./shoe";

export type PlayerAction = "hit" | "stand" | "double" | "split" | "surrender";

export type HandResult = "blackjack" | "win" | "push" | "lose" | "bust" | "surrender";

export interface PlayerHand {
  cards: Card[];
  bet: number;
  doubled: boolean;
  surrendered: boolean;
  /** True for any hand created by a split, including the original hand once split. */
  fromSplit: boolean;
  splitAces: boolean;
  done: boolean;
  result?: HandResult;
  /** Net win/loss for this hand once settled (stake excluded). */
  net?: number;
}

export type Phase = "betting" | "insurance" | "player" | "settled";

export interface Rig {
  player: [Rank, Rank];
  dealerUp: Rank;
  dealerHole?: Rank;
}

export interface GameState {
  rules: Rules;
  shoe: Shoe;
  phase: Phase;
  bankroll: number;
  hands: PlayerHand[];
  active: number;
  dealer: Card[];
  holeRevealed: boolean;
  /** Early surrender: the dealer has not peeked yet; the first non-surrender action triggers it. */
  peekPending: boolean;
  insuranceBet: number;
  /** Net result of the insurance side bet once resolved. */
  insuranceNet?: number;
  /** True for the round that started on a fresh shoe. */
  freshShoe: boolean;
  roundId: number;
  lastBet: number;
}

export type GameAction =
  | { type: "deal"; bet: number; rig?: Rig }
  | { type: "insurance"; take: boolean }
  | { type: PlayerAction }
  | { type: "shuffle"; seed?: number }
  | { type: "setRules"; rules: Rules; seed?: number }
  | { type: "setBankroll"; bankroll: number };

export function createGame(opts: { rules: Rules; bankroll: number; seed: number }): GameState {
  return {
    rules: opts.rules,
    shoe: buildShoe(opts.rules.decks, opts.rules.penetration, opts.seed),
    phase: "betting",
    bankroll: opts.bankroll,
    hands: [],
    active: 0,
    dealer: [],
    holeRevealed: false,
    peekPending: false,
    insuranceBet: 0,
    freshShoe: true,
    roundId: 0,
    lastBet: 0,
  };
}

// ---------- queries ----------

/** No round in progress: bets, rules and the shoe may change. */
export function betweenHands(s: GameState): boolean {
  return s.phase === "betting" || s.phase === "settled";
}

export function activeHand(s: GameState): PlayerHand | undefined {
  return s.phase === "player" ? s.hands[s.active] : undefined;
}

export function canDoubleTotal(rules: Rules, t: HandTotal): boolean {
  if (rules.doubleOn === "any") return true;
  if (t.soft) return false;
  return rules.doubleOn === "9-11" ? t.total >= 9 && t.total <= 11 : t.total >= 10 && t.total <= 11;
}

function canSplit(rules: Rules, h: PlayerHand, handCount: number, bankroll: number): boolean {
  return h.cards.length === 2 && isPair(h.cards) && handCount < rules.maxHands && bankroll >= h.bet && (!h.splitAces || rules.resplitAces);
}

/** A split hand that just got its second card stands on 21, and split aces stand unless they may be hit or split again. */
function standIfFinished(h: PlayerHand, rules: Rules, handCount: number, bankroll: number) {
  if (handTotal(h.cards).total === 21 || (h.splitAces && !rules.hitSplitAces && !canSplit(rules, h, handCount, bankroll))) h.done = true;
}

export function legalActions(s: GameState): Set<PlayerAction> {
  const out = new Set<PlayerAction>();
  const h = activeHand(s);
  if (!h || h.done) return out;
  const { rules } = s;
  out.add("stand");
  if (canSplit(rules, h, s.hands.length, s.bankroll)) out.add("split");
  if (h.splitAces && !rules.hitSplitAces) return out;
  out.add("hit");
  const twoCards = h.cards.length === 2;
  if (twoCards && s.bankroll >= h.bet && canDoubleTotal(rules, handTotal(h.cards)) && (!h.fromSplit || rules.doubleAfterSplit))
    out.add("double");
  if (twoCards && s.hands.length === 1 && rules.surrender !== "none") out.add("surrender");
  return out;
}

// ---------- reducer ----------

export function gameReducer(s: GameState, a: GameAction): GameState {
  switch (a.type) {
    case "deal":
      return deal(s, a.bet, a.rig);
    case "insurance":
      return insurance(s, a.take);
    case "shuffle":
      return { ...s, shoe: buildShoe(s.rules.decks, s.rules.penetration, a.seed ?? s.shoe.seed + 1), freshShoe: true };
    case "setRules": {
      const shoeChanged = a.rules.decks !== s.rules.decks || a.rules.penetration !== s.rules.penetration;
      return {
        ...s,
        rules: a.rules,
        shoe: shoeChanged ? buildShoe(a.rules.decks, a.rules.penetration, a.seed ?? s.shoe.seed + 1) : s.shoe,
      };
    }
    case "setBankroll":
      return betweenHands(s) ? { ...s, bankroll: a.bankroll } : s;
    default:
      return playerAction(s, a.type);
  }
}

function deal(s: GameState, bet: number, rig?: Rig): GameState {
  if (!betweenHands(s)) return s;
  if (bet <= 0 || bet > s.bankroll) return s;

  let shoe = s.shoe;
  let freshShoe = false;
  if (cutCardReached(shoe) || shoe.cards.length < 20) {
    shoe = buildShoe(s.rules.decks, s.rules.penetration, shoe.seed + 1);
    freshShoe = true;
  }

  const take = (rank: Rank | undefined, seen = true): Card => {
    const [c, next] = rank ? drawRank(shoe, rank, seen) : draw(shoe, seen);
    shoe = next;
    return c;
  };
  // Real dealing order: P, D(up), P, D(hole).
  const p1 = take(rig?.player[0]);
  const up = take(rig?.dealerUp);
  const p2 = take(rig?.player[1]);
  const hole = take(rig?.dealerHole, false);

  let next: GameState = {
    ...s,
    shoe,
    freshShoe,
    phase: "player",
    bankroll: s.bankroll - bet,
    hands: [{ cards: [p1, p2], bet, doubled: false, surrendered: false, fromSplit: false, splitAces: false, done: false }],
    active: 0,
    dealer: [up, hole],
    holeRevealed: false,
    peekPending: false,
    insuranceBet: 0,
    insuranceNet: undefined,
    roundId: s.roundId + 1,
    lastBet: bet,
  };

  if (up.rank === "A" && s.rules.insurance && s.rules.dealerPeeks) return { ...next, phase: "insurance" };
  next = afterInsuranceWindow(next);
  return next;
}

function insurance(s: GameState, take: boolean): GameState {
  if (s.phase !== "insurance") return s;
  const cost = take ? s.hands[0].bet / 2 : 0;
  if (cost > s.bankroll) return s;
  return afterInsuranceWindow({ ...s, bankroll: s.bankroll - cost, insuranceBet: cost, phase: "player" });
}

function dealerHasBlackjack(s: GameState): boolean {
  return isNatural(s.dealer);
}

function upIsTenOrAce(s: GameState): boolean {
  const v = cardValue(s.dealer[0].rank);
  return v === 10 || v === 11;
}

/** After the insurance decision (or when none was offered): peek, early surrender window, naturals. */
function afterInsuranceWindow(s: GameState): GameState {
  const { rules } = s;
  if (rules.dealerPeeks && upIsTenOrAce(s)) {
    if (rules.surrender === "early" && !isNatural(s.hands[0].cards)) return { ...s, phase: "player", peekPending: true };
    return resolvePeek(s);
  }
  if (rules.surrender === "early" && !rules.dealerPeeks && upIsTenOrAce(s) && !isNatural(s.hands[0].cards))
    return { ...s, phase: "player" };
  if (isNatural(s.hands[0].cards)) return finishRound(s);
  return { ...s, phase: "player" };
}

function resolvePeek(s: GameState): GameState {
  const peeked = { ...s, peekPending: false };
  if (dealerHasBlackjack(peeked) || isNatural(peeked.hands[0].cards)) return finishRound(peeked);
  return { ...peeked, phase: "player" };
}

function playerAction(s: GameState, action: PlayerAction): GameState {
  if (s.phase !== "player") return s;
  if (!legalActions(s).has(action)) return s;

  if (s.peekPending && action !== "surrender") {
    const peeked = resolvePeek(s);
    if (peeked.phase !== "player") return peeked;
    s = peeked;
  }

  const hands = s.hands.map((h) => ({ ...h, cards: [...h.cards] }));
  const h = hands[s.active];
  let shoe = s.shoe;
  let bankroll = s.bankroll;
  const drawTo = (hand: PlayerHand) => {
    const [c, next] = draw(shoe);
    shoe = next;
    hand.cards.push(c);
  };

  switch (action) {
    case "stand":
      h.done = true;
      break;
    case "hit": {
      drawTo(h);
      const t = handTotal(h.cards).total;
      if (t >= 21) h.done = true;
      break;
    }
    case "double":
      bankroll -= h.bet;
      h.bet *= 2;
      h.doubled = true;
      drawTo(h);
      h.done = true;
      break;
    case "surrender":
      h.surrendered = true;
      h.done = true;
      break;
    case "split": {
      bankroll -= h.bet;
      const aces = h.cards[0].rank === "A";
      const second: PlayerHand = {
        cards: [h.cards[1]],
        bet: h.bet,
        doubled: false,
        surrendered: false,
        fromSplit: true,
        splitAces: aces,
        done: false,
      };
      h.cards = [h.cards[0]];
      h.fromSplit = true;
      h.splitAces = aces;
      drawTo(h);
      hands.splice(s.active + 1, 0, second);
      standIfFinished(h, s.rules, hands.length, bankroll);
      break;
    }
  }

  const next: GameState = { ...s, hands, shoe, bankroll };
  if (action === "surrender") return finishRound(next);
  return advance(next);
}

/** Moves to the next unfinished hand (dealing its second card after a split), or to the dealer. */
function advance(s: GameState): GameState {
  let i = s.active;
  let shoe = s.shoe;
  const hands = s.hands.map((h) => ({ ...h, cards: [...h.cards] }));
  while (i < hands.length && hands[i].done) {
    i++;
    const h = hands[i];
    if (h && h.cards.length === 1) {
      const [c, next] = draw(shoe);
      shoe = next;
      h.cards.push(c);
      standIfFinished(h, s.rules, hands.length, s.bankroll);
    }
  }
  const next = { ...s, hands, shoe, active: Math.min(i, hands.length - 1) };
  if (i >= hands.length) return finishRound(next);
  return next;
}

/** Dealer plays out (if anyone is still live), then every bet is settled. */
function finishRound(s: GameState): GameState {
  let shoe = revealCard(s.shoe, s.dealer[1]);
  const dealer = [...s.dealer];
  const { rules } = s;
  const dealerBJ = isNatural(dealer);
  const playerNatural = s.hands.length === 1 && isNatural(s.hands[0].cards);

  const live = s.hands.some((h) => !h.surrendered && handTotal(h.cards).total <= 21);
  const needsDealer = live && !dealerBJ && !playerNatural;
  if (needsDealer) {
    for (;;) {
      const t = handTotal(dealer);
      if (t.total > 17 || (t.total === 17 && !(t.soft && rules.dealerHitsSoft17))) break;
      const [c, next] = draw(shoe);
      shoe = next;
      dealer.push(c);
    }
  }
  const d = handTotal(dealer).total;

  let bankroll = s.bankroll;
  const hands = s.hands.map((h): PlayerHand => {
    const p = handTotal(h.cards).total;
    const natural = playerNatural && isNatural(h.cards);
    let result: HandResult;
    let net: number;
    if (h.surrendered && !(dealerBJ && rules.surrender === "late")) {
      // Early surrender beats a dealer blackjack. Late surrender doesn't, which only matters without a peek (ENHC).
      result = "surrender";
      net = -h.bet / 2;
    } else if (dealerBJ) {
      // With a peek, doubles/splits never happen against a dealer BJ. Without one (ENHC), every bet is lost.
      result = natural ? "push" : "lose";
      net = natural ? 0 : -h.bet;
    } else if (natural) {
      result = "blackjack";
      net = h.bet * rules.blackjackPayout;
    } else if (p > 21) {
      result = "bust";
      net = -h.bet;
    } else if (d > 21 || p > d) {
      result = "win";
      net = h.bet;
    } else if (p === d) {
      result = "push";
      net = 0;
    } else {
      result = "lose";
      net = -h.bet;
    }
    bankroll += h.bet + net;
    return { ...h, done: true, result, net };
  });

  let insuranceNet: number | undefined;
  if (s.insuranceBet > 0) {
    insuranceNet = dealerBJ ? s.insuranceBet * 2 : -s.insuranceBet;
    if (dealerBJ) bankroll += s.insuranceBet * 3;
  }

  return { ...s, shoe, dealer, hands, bankroll, insuranceNet, holeRevealed: true, peekPending: false, phase: "settled" };
}

export function roundNet(s: GameState): number {
  return s.hands.reduce((sum, h) => sum + (h.net ?? 0), 0) + (s.insuranceNet ?? 0);
}
