import { deal, rank, type Card } from "./deck";
import {
  classifyCombination,
  compareCards,
  compareCombination,
  canChop,
  instantWin,
  type Combination,
  type TienLenRules,
} from "./tien-len";

export interface ClimbRules extends TienLenRules {
  instant: string[];
  finishEarly: boolean;
  noFinalTwo: boolean;
}
export type ClimbRound = ReturnType<typeof createClimb>;

export function createClimb(
  deck: Card[],
  seats: number[],
  rules: ClimbRules,
  leader?: number,
) {
  const hands = deal(deck, seats, 13);
  const low = Object.values(hands).flat().sort(compareCards)[0];
  const actor = leader ?? seats.find((id) => hands[id].includes(low))!;
  const winners = seats.filter((id) => instantWin(hands[id], rules.instant));
  return {
    seats,
    deck,
    hands,
    rules,
    actor,
    opening: leader === undefined ? low : undefined,
    pile: [] as Card[],
    table: undefined as Combination | undefined,
    last: -1,
    passed: new Set<number>(),
    finished: [...winners],
    winners,
    done: winners.length > 0,
    played: new Set<number>(),
    chops: 0,
    finishesWithThree: undefined as number | undefined,
    lastPass: undefined as number | undefined,
    compensates: undefined as number | undefined,
  };
}

export function playClimb(s: ClimbRound, id: number, cards: Card[] | null) {
  if (s.done || !s.hands[id]?.length)
    throw new Error("Bạn đã hết lượt trong ván này.");
  if (cards) {
    const next = classifyCombination(cards, s.rules.variant);
    const override =
      s.rules.variant === "south" &&
      s.rules.outOfTurnFourPairs &&
      next.kind === "pairRun" &&
      cards.length === 8 &&
      s.table &&
      compareCombination(next, s.table, s.rules);
    if ((s.actor !== id || s.passed.has(id)) && !override)
      throw new Error("Bạn chưa được đánh ở vòng này.");
    if (!cards.every((card) => s.hands[id].includes(card)))
      throw new Error("Bạn không có lá đã chọn.");
    if (s.opening !== undefined && !cards.includes(s.opening))
      throw new Error("Nước đầu phải có lá thấp nhất đã chia.");
    if (s.table && !compareCombination(next, s.table, s.rules))
      throw new Error("Bộ bài này không chặn được bài trên bàn.");
    if (
      s.rules.noFinalTwo &&
      s.hands[id].length === cards.length &&
      cards.some((card) => rank(card) === 2) &&
      s.table
    )
      throw new Error(
        "Không được chặn để chốt bằng heo. Nếu chỉ còn heo, hãy mở vòng mới để đánh.",
      );
    if (s.table && canChop(next, s.table, s.rules)) s.chops++;
    if (s.table) s.pile.push(...s.table.cards);
    s.table = next;
    s.opening = undefined;
    s.last = id;
    s.passed.delete(id);
    s.played.add(id);
    s.hands[id] = s.hands[id].filter((card) => !cards.includes(card));
    if (!s.hands[id].length) {
      s.finished.push(id);
      if (cards.length === 1 && cards[0] === 4 && s.finished.length === 1)
        s.finishesWithThree = id;
      if (s.finished.length === 1) s.compensates = s.lastPass;
    }
    s.lastPass = undefined;
    if (
      s.finished.length >= s.seats.length - 1 ||
      (s.rules.finishEarly && s.finished.length)
    ) {
      s.done = true;
      s.winners = [s.finished[0]];
      s.actor = -1;
      return;
    }
  } else {
    if (s.actor !== id || !s.table)
      throw new Error("Bạn chỉ có thể bỏ lượt khi tới lượt chặn.");
    s.passed.add(id);
    s.lastPass = id;
  }
  const i = s.seats.indexOf(id);
  const order = [...s.seats.slice(i + 1), ...s.seats.slice(0, i + 1)];
  const waiting = order.find(
    (seat) => seat !== s.last && s.hands[seat].length && !s.passed.has(seat),
  );
  if (waiting !== undefined) {
    s.actor = waiting;
    return;
  }
  s.pile.push(...s.table!.cards);
  s.table = undefined;
  s.passed.clear();
  s.lastPass = undefined;
  const last = s.seats.indexOf(s.last);
  s.actor = [...s.seats.slice(last), ...s.seats.slice(0, last)].find(
    (seat) => s.hands[seat].length,
  )!;
}
