import { deal, type Card } from "./deck";
import { bestHand, compareHands, partitionPots } from "./holdem";

type Player = {
  id: number;
  stack: number;
  paid: number;
  bet: number;
  folded: boolean;
  actedAt?: number;
  facedRaise?: number;
};
export type PokerRound = ReturnType<typeof createPoker>;
export type PokerMove = "fold" | "check" | "call" | "raise" | "all-in";
const rotate = <T>(list: readonly T[], start: number) => [
  ...list.slice(start),
  ...list.slice(0, start),
];

export function createPoker(
  deck: Card[],
  seats: number[],
  stacks: Record<number, number>,
  dealer: number,
  small: number,
  big: number,
) {
  const players: Player[] = seats
    .filter((id) => stacks[id] > 0)
    .map((id) => ({ id, stack: stacks[id], paid: 0, bet: 0, folded: false }));
  if (players.length < 2) throw new Error("Cần ít nhất hai người còn chip.");
  const button = players.findIndex((p) => p.id === dealer);
  const sb = (button + (players.length === 2 ? 0 : 1)) % players.length;
  const bb = (sb + 1) % players.length;
  const state = {
    players,
    deck,
    small,
    big,
    dealer,
    sb: players[sb].id,
    bb: players[bb].id,
    hands: deal(
      deck,
      players.map((p) => p.id),
      2,
    ),
    board: [] as Card[],
    burned: [] as Card[],
    street: 0,
    target: big,
    increment: big,
    actor: -1,
    done: false,
    won: {} as Record<number, number>,
    showdown: {} as Record<number, ReturnType<typeof bestHand>>,
    settledPots: [] as ReturnType<typeof partitionPots>["pots"],
  };
  pay(players[sb], Math.min(small, players[sb].stack));
  pay(players[bb], Math.min(big, players[bb].stack));
  continuePoker(state, bb);
  return state;
}

function pay(player: Player, amount: number) {
  player.stack -= amount;
  player.paid += amount;
  player.bet += amount;
}
export function pokerOptions(s: PokerRound, id: number) {
  const p = s.players.find((p) => p.id === id);
  if (!p || s.done || id !== s.actor) return;
  const max = p.stack + p.bet;
  const call = Math.max(0, s.target - p.bet);
  const min = s.target === 0 ? s.big : s.target + s.increment;
  const canRaise =
    max > s.target &&
    (p.actedAt === undefined || s.target - p.actedAt >= p.facedRaise!) &&
    s.players.some((other) => other !== p && !other.folded && other.stack > 0);
  return { call, min, max, canRaise, stack: p.stack };
}

export function playPoker(
  s: PokerRound,
  id: number,
  move: PokerMove,
  amount?: number,
) {
  const options = pokerOptions(s, id);
  if (!options) throw new Error("Chưa đến lượt bạn.");
  const i = s.players.findIndex((p) => p.id === id);
  const p = s.players[i];
  if (move === "fold") p.folded = true;
  else if (move === "check") {
    if (options.call) throw new Error("Còn chip cần theo.");
  } else if (
    move === "call" ||
    (move === "all-in" && options.max <= s.target)
  ) {
    if (!options.call) throw new Error("Bạn có thể check.");
    pay(p, Math.min(options.call, p.stack));
  } else {
    const to = move === "all-in" ? options.max : amount;
    if (
      !options.canRaise ||
      to === undefined ||
      !Number.isSafeInteger(to) ||
      to <= s.target ||
      to > options.max ||
      (to < options.min && to !== options.max)
    )
      throw new Error(
        "Mức tăng chip không hợp lệ hoặc chưa mở lại quyền tăng.",
      );
    const increase = to - s.target;
    if (increase >= s.increment) s.increment = increase;
    s.target = to;
    pay(p, to - p.bet);
  }
  p.actedAt = s.target;
  p.facedRaise = s.increment;
  continuePoker(s, i);
}

function continuePoker(s: PokerRound, after: number) {
  while (true) {
    const live = s.players.filter((p) => !p.folded);
    if (live.length === 1) return settle(s, live);
    const funded = live.filter((p) => p.stack > 0);
    const target =
      funded.length === 1
        ? Math.max(...live.filter((p) => p !== funded[0]).map((p) => p.bet))
        : s.target;
    if (funded.length === 1) s.target = target;
    const next = rotate(s.players, (after + 1) % s.players.length).find(
      (p) =>
        !p.folded &&
        p.stack > 0 &&
        (p.bet < target || (funded.length > 1 && p.actedAt === undefined)),
    );
    if (next) {
      s.actor = next.id;
      return;
    }
    if (s.street === 3) return settle(s, live);
    s.street++;
    s.burned.push(s.deck.shift()!);
    s.board.push(...s.deck.splice(0, s.street === 1 ? 3 : 1));
    for (const p of s.players) {
      p.bet = 0;
      p.actedAt = undefined;
      p.facedRaise = undefined;
    }
    s.target = 0;
    s.increment = s.big;
    after = s.players.findIndex((p) => p.id === s.dealer);
  }
}

function settle(s: PokerRound, live: Player[]) {
  const { pots, refunds } = partitionPots(s.players);
  const order = rotate(
    s.players,
    (s.players.findIndex((p) => p.id === s.dealer) + 1) % s.players.length,
  );
  if (live.length > 1)
    for (const p of live)
      s.showdown[p.id] = bestHand([...s.hands[p.id], ...s.board]);
  for (const pot of pots) {
    const eligible = order.filter((p) => pot.eligible.includes(p.id));
    let winners = eligible.length ? eligible : live;
    if (live.length > 1) {
      const best = winners.reduce((a, b) =>
        compareHands(s.showdown[a.id].value, s.showdown[b.id].value) >= 0
          ? a
          : b,
      );
      winners = winners.filter(
        (p) =>
          compareHands(s.showdown[p.id].value, s.showdown[best.id].value) === 0,
      );
    }
    winners.forEach((p, index) => {
      s.won[p.id] =
        (s.won[p.id] ?? 0) +
        Math.floor(pot.amount / winners.length) +
        Number(index < pot.amount % winners.length);
    });
  }
  for (const p of s.players)
    p.stack += (s.won[p.id] ?? 0) + (refunds[p.id] ?? 0);
  s.settledPots = pots;
  s.done = true;
  s.actor = -1;
}
