import { deal, rank, suit, type Card } from "./deck";

export interface TanRules {
  limit: 0 | 6 | 8;
  multiple: boolean;
  addOnTake: boolean;
}
type Slot = { id: number; card: Card; by: number; defense: Card | null };
export type TanRound = ReturnType<typeof createTan>;
export const canDefend = (attack: Card, defense: Card, trump: number) =>
  suit(attack) === suit(defense)
    ? rank(defense) > rank(attack)
    : suit(defense) === trump;

const after = (seats: number[], id: number) => {
  const index = seats.indexOf(id) + 1;
  return [...seats.slice(index), ...seats.slice(0, index)];
};

export function createTan(
  deck: Card[],
  seats: number[],
  attacker: number,
  rules: TanRules,
) {
  const hands = deal(deck, seats, 8);
  const trump = deck.shift()!;
  deck.push(trump);
  const defender = after(seats, attacker)[0];
  return {
    hands,
    deck,
    seats,
    rules,
    trump,
    attacker,
    defender,
    actor: attacker,
    slots: [] as Slot[],
    resolved: undefined as
      | { bout: number; cards: Card[]; taker: number | null }
      | undefined,
    discarded: [] as Card[],
    finished: [] as number[],
    passed: new Set<number>(),
    max: Math.min(rules.limit || 52, hands[defender].length),
    bout: 1,
    taking: false,
    done: false,
    loser: undefined as number | undefined,
  };
}

export function playTan(
  s: TanRound,
  id: number,
  move: string,
  cards: Card[],
  slotId?: number,
) {
  if (s.done || s.actor !== id) throw new Error("Chưa đến lượt bạn.");
  const defended = s.slots.every((slot) => slot.defense !== null);
  if (move === "attack") {
    if (id === s.defender || (!defended && !s.taking))
      throw new Error("Đợi người bị tấn đỡ bài.");
    if (
      !cards.length ||
      cards.length > s.max - s.slots.length ||
      new Set(cards).size !== cards.length ||
      !cards.every((card) => s.hands[id].includes(card))
    )
      throw new Error("Số lá tấn vượt giới hạn hoặc bạn chưa có lá đó.");
    if (!s.slots.length) {
      if (
        cards.length > 1 &&
        (!s.rules.multiple ||
          cards.some((card) => rank(card) !== rank(cards[0])))
      )
        throw new Error(
          "Tấn mở bằng một lá hoặc nhiều lá cùng số khi đã bật luật.",
        );
    } else {
      const possible = new Set(
        s.slots.flatMap((slot) =>
          slot.defense === null
            ? [rank(slot.card)]
            : [rank(slot.card), rank(slot.defense)],
        ),
      );
      if (!cards.every((card) => possible.has(rank(card))))
        throw new Error("Tấn thêm phải trùng số với bài trên bàn.");
    }
    for (const card of cards)
      s.slots.push({
        id: s.bout * 52 + s.slots.length,
        card,
        defense: null,
        by: id,
      });
    s.hands[id] = s.hands[id].filter((card) => !cards.includes(card));
    if (s.taking) {
      s.passed.add(id);
      extra(s);
    } else {
      s.passed.clear();
      s.actor = s.defender;
    }
  } else if (move === "defend") {
    const slot = s.slots.find((slot) => slot.id === slotId);
    if (
      id !== s.defender ||
      s.taking ||
      !slot ||
      slot.defense !== null ||
      cards.length !== 1 ||
      !s.hands[id].includes(cards[0]) ||
      !canDefend(slot.card, cards[0], suit(s.trump))
    )
      throw new Error("Lá này không đỡ được lá tấn đã chọn.");
    slot.defense = cards[0];
    s.hands[id] = s.hands[id].filter((card) => card !== cards[0]);
    if (s.slots.every((slot) => slot.defense !== null)) extra(s);
  } else if (move === "pass") {
    if (!s.slots.length || id === s.defender || (!defended && !s.taking))
      throw new Error("Chưa thể dừng tấn.");
    s.passed.add(id);
    extra(s);
  } else if (move === "take" && id === s.defender && !defended && !s.taking) {
    s.taking = true;
    if (s.rules.addOnTake) extra(s);
    else resolve(s);
  } else {
    throw new Error("Thao tác không hợp lệ cho lượt tấn này.");
  }
}

function extra(s: TanRound) {
  const next = [s.attacker, ...after(s.seats, s.attacker).slice(0, -1)].find(
    (id) => id !== s.defender && s.hands[id].length && !s.passed.has(id),
  );
  if (
    next === undefined ||
    s.slots.length >= s.max ||
    (!s.taking && !s.hands[s.defender].length)
  )
    resolve(s);
  else s.actor = next;
}

function resolve(s: TanRound) {
  const cards = s.slots.flatMap(({ card, defense }) =>
    defense === null ? [card] : [card, defense],
  );
  s.resolved = { bout: s.bout, cards, taker: s.taking ? s.defender : null };
  if (s.taking) s.hands[s.defender].push(...cards);
  else s.discarded.push(...cards);
  const order = [
    s.attacker,
    ...after(s.seats, s.attacker).filter(
      (id) => id !== s.attacker && id !== s.defender,
    ),
    s.defender,
  ];
  for (const id of order) {
    if (s.finished.includes(id)) continue;
    while (s.deck.length && s.hands[id].length < 8)
      s.hands[id].push(s.deck.shift()!);
  }
  if (!s.deck.length)
    s.finished.push(
      ...order.filter((id) => !s.finished.includes(id) && !s.hands[id].length),
    );
  const live = s.seats.filter((id) => !s.finished.includes(id));
  s.slots = [];
  if (live.length <= 1) {
    s.loser = live[0];
    s.done = true;
    s.actor = -1;
    return;
  }
  const fromDefender = after(s.seats, s.defender).filter((id) =>
    live.includes(id),
  );
  s.attacker =
    !s.taking && live.includes(s.defender) ? s.defender : fromDefender[0];
  s.defender = after(live, s.attacker)[0];
  s.actor = s.attacker;
  s.max = Math.min(s.rules.limit || 52, s.hands[s.defender].length);
  s.taking = false;
  s.passed.clear();
  s.bout++;
}
