import { rank, suit, type Card } from "./deck";

export const handNames = [
  "Mậu thầu",
  "Một đôi",
  "Hai đôi",
  "Bộ ba",
  "Sảnh",
  "Thùng",
  "Cù lũ",
  "Tứ quý",
  "Thùng phá sảnh",
  "Sảnh chúa",
];

export function compareHands(a: readonly number[], b: readonly number[]) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference) return difference;
  }
  return 0;
}

function evaluateFive(cards: Card[]) {
  const values = cards.map(rank).sort((a, b) => b - a);
  const unique = [...new Set(values)];
  const groups = unique
    .map((value) => ({
      value,
      count: values.filter((v) => v === value).length,
    }))
    .sort((a, b) => b.count - a.count || b.value - a.value);
  const [first, second] = groups;
  const flush = cards.every((card) => suit(card) === suit(cards[0]));
  const straight =
    unique.length === 5
      ? unique[0] - unique[4] === 4
        ? unique[0]
        : unique.join(",") === "14,5,4,3,2"
          ? 5
          : 0
      : 0;
  if (flush && straight) return [straight === 14 ? 9 : 8, straight];
  if (first.count === 4) return [7, first.value, second.value];
  if (first.count === 3 && second.count === 2)
    return [6, first.value, second.value];
  if (flush) return [5, ...values];
  if (straight) return [4, straight];
  if (first.count === 3) return [3, ...groups.map((group) => group.value)];
  if (first.count === 2)
    return [second.count === 2 ? 2 : 1, ...groups.map((group) => group.value)];
  return [0, ...values];
}

export function bestHand(cards: readonly Card[]) {
  if (
    cards.length < 5 ||
    cards.length > 7 ||
    new Set(cards).size !== cards.length
  )
    throw new Error("Cần 5–7 lá bài khác nhau để so bài.");
  let best = { cards: [] as Card[], value: [] as number[], name: "" };
  const selected: Card[] = [];
  function visit(start: number) {
    if (selected.length === 5) {
      const value = evaluateFive(selected);
      if (!best.cards.length || compareHands(value, best.value) > 0)
        best = { cards: [...selected], value, name: handNames[value[0]] };
      return;
    }
    for (let i = start; i <= cards.length - (5 - selected.length); i++) {
      selected.push(cards[i]);
      visit(i + 1);
      selected.pop();
    }
  }
  visit(0);
  return best;
}

export function partitionPots(
  players: readonly { id: number; paid: number; folded: boolean }[],
) {
  const levels = [...new Set(players.map((p) => p.paid))]
    .filter((n) => n > 0)
    .sort((a, b) => a - b);
  let previous = 0;
  const pots: { amount: number; eligible: number[] }[] = [];
  const refunds: Record<number, number> = {};
  for (const level of levels) {
    const contributors = players.filter((p) => p.paid >= level);
    const amount = (level - previous) * contributors.length;
    previous = level;
    if (contributors.length === 1) refunds[contributors[0].id] = amount;
    else
      pots.push({
        amount,
        eligible: contributors.filter((p) => !p.folded).map((p) => p.id),
      });
  }
  return { pots, refunds };
}
