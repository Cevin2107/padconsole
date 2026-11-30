import { rank, suit, type Card } from "../../packages/cards/deck";
import { bestHand, compareHands } from "../../packages/cards/holdem";
import {
  pokerOptions,
  type PokerRound,
} from "../../packages/cards/poker-round";
import { canDefend, type TanRound } from "../../packages/cards/tan";
import {
  classifyCombination,
  compareCards,
  compareCombination,
  type Combination,
} from "../../packages/cards/tien-len";
import type { ClimbRound } from "../../packages/cards/tien-len-round";
import type { CardAction } from "../../packages/cards/protocol";

type BotMove = Pick<CardAction, "move" | "cards" | "amount" | "target">;

export function pokerBotMove(state: PokerRound, id: number): BotMove {
  const options = pokerOptions(state, id)!;
  const hand = state.hands[id];
  const [low, high] = hand.map(rank).sort((a, b) => a - b);
  const suited = suit(hand[0]) === suit(hand[1]);
  const pot = state.players.reduce((sum, player) => sum + player.paid, 0);
  let strong = low === high && high >= 10;
  let playable =
    low === high || high >= 12 || (suited && high >= 9 && high - low <= 3);
  if (state.board.length >= 3) {
    const value = bestHand([...hand, ...state.board]).value;
    const improvesBoard =
      state.board.length < 5 ||
      compareHands(value, bestHand(state.board).value) > 0;
    strong =
      improvesBoard && (value[0] >= 3 || (value[0] === 2 && low === high));
    playable = improvesBoard && value[0] >= 1;
  }
  if (
    strong &&
    options.canRaise &&
    options.min <= options.max &&
    options.call <= Math.max(state.big, pot / 3)
  ) {
    return { move: "raise", cards: [], amount: options.min };
  }
  if (!options.call) return { move: "check", cards: [] };
  const price = Math.min(options.call, options.stack);
  return {
    move:
      strong || (playable && price <= Math.max(state.big, pot / 3))
        ? "call"
        : "fold",
    cards: [],
  };
}

export function climbBotMove(state: ClimbRound, id: number): BotMove {
  const hand = state.hands[id];
  let best: Combination | undefined;
  // A Tiến lên hand has at most 13 cards. Filter impossible rank shapes before applying the shared rules.
  for (let mask = 1; mask < 1 << hand.length; mask++) {
    const cards = hand.filter((_, index) => mask & (1 << index));
    if (state.opening !== undefined && !cards.includes(state.opening)) continue;
    const sizes = new Map<number, number>();
    for (const card of cards) {
      const value = rank(card) === 2 ? 15 : rank(card);
      sizes.set(value, (sizes.get(value) ?? 0) + 1);
    }
    if (sizes.size > 1) {
      const values = [...sizes.keys()];
      const count = cards.length / sizes.size;
      if (
        sizes.size < 3 ||
        Math.max(...values) === 15 ||
        Math.max(...values) - Math.min(...values) !== sizes.size - 1
      )
        continue;
      if (
        count !== 1 &&
        (count !== 2 ||
          state.rules.variant !== "south" ||
          [...sizes.values()].some((size) => size !== 2))
      )
        continue;
      if (
        state.rules.variant === "north" &&
        cards.some((card) => suit(card) !== suit(cards[0]))
      )
        continue;
    } else if (
      state.rules.variant === "north" &&
      cards.length === 2 &&
      Math.floor(suit(cards[0]) / 2) !== Math.floor(suit(cards[1]) / 2)
    )
      continue;

    const next = classifyCombination(cards, state.rules.variant);
    if (
      state.table &&
      (!compareCombination(next, state.table, state.rules) ||
        (state.rules.noFinalTwo &&
          cards.length === hand.length &&
          sizes.has(15)))
    )
      continue;
    if (
      !best ||
      cards.length > best.cards.length ||
      (cards.length === best.cards.length &&
        compareCards(next.high, best.high) < 0)
    )
      best = next;
  }
  return best
    ? { move: "play", cards: best.cards }
    : { move: "pass", cards: [] };
}

export function tanBotMove(state: TanRound, id: number): BotMove {
  const trump = suit(state.trump);
  const hand = [...state.hands[id]].sort(
    (a, b) =>
      Number(suit(a) === trump) - Number(suit(b) === trump) ||
      rank(a) - rank(b),
  );
  if (id === state.defender) {
    const choices = state.slots
      .filter((slot) => slot.defense === null)
      .map((slot) => ({
        slot,
        legal: hand.filter((card) => canDefend(slot.card, card, trump)),
      }))
      .sort((a, b) => a.legal.length - b.legal.length);
    const first = choices[0];
    if (!first?.legal.length) return { move: "take", cards: [] };
    const card =
      first.legal.find((candidate) =>
        choices
          .slice(1)
          .every(({ legal }) => legal.length !== 1 || legal[0] !== candidate),
      ) ?? first.legal[0];
    return { move: "defend", cards: [card], target: first.slot.id };
  }
  if (!state.slots.length) {
    const cards = state.rules.multiple
      ? hand.filter((card) => rank(card) === rank(hand[0])).slice(0, state.max)
      : [hand[0]];
    return { move: "attack", cards };
  }
  const ranks = new Set(
    state.slots.flatMap(({ card, defense }) =>
      defense === null ? [rank(card)] : [rank(card), rank(defense)],
    ),
  );
  const extra: Card[] = hand
    .filter(
      (card) => ranks.has(rank(card)) && (state.taking || suit(card) !== trump),
    )
    .slice(0, state.max - state.slots.length);
  return extra.length
    ? { move: "attack", cards: extra }
    : { move: "pass", cards: [] };
}
