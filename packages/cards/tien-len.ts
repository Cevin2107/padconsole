import { rank, suit, type Card } from "./deck";

export type Variant = "south" | "north";
export type Kind =
  | "single"
  | "pair"
  | "triple"
  | "quad"
  | "straight"
  | "pairRun";
export interface Combination {
  kind: Kind;
  cards: Card[];
  high: Card;
}
export interface TienLenRules {
  variant: Variant;
  looseTriples?: boolean;
  crossColorTwos?: boolean;
  quadCutsPair?: boolean;
  outOfTurnFourPairs?: boolean;
  chopTriplePairs?: boolean;
  chopQuad?: boolean;
  chopFourPairs?: boolean;
}

const value = (card: Card) => (rank(card) === 2 ? 15 : rank(card));
const color = (card: Card) => Math.floor(suit(card) / 2);
export const compareCards = (a: Card, b: Card) =>
  value(a) - value(b) || suit(a) - suit(b);

export function classifyCombination(
  input: readonly Card[],
  variant: Variant,
): Combination {
  const cards = [...input].sort(compareCards);
  if (
    !cards.length ||
    cards.length > 13 ||
    new Set(cards).size !== cards.length ||
    cards.some((card) => !Number.isInteger(card) || card < 0 || card > 51)
  )
    throw new Error("Hãy chọn các lá bài hợp lệ và khác nhau.");
  const counts = new Map<number, number>();
  for (const card of cards)
    counts.set(value(card), (counts.get(value(card)) ?? 0) + 1);
  const values = [...counts.keys()];
  const high = cards[cards.length - 1];
  const result = (kind: Kind) => ({ kind, cards, high });
  if (values.length === 1 && cards.length <= 4) {
    if (
      variant === "north" &&
      cards.length === 2 &&
      color(cards[0]) !== color(high)
    )
      throw new Error("Đôi miền Bắc phải cùng màu.");
    return result(
      (["single", "pair", "triple", "quad"] as const)[cards.length - 1],
    );
  }
  const consecutive =
    value(high) !== 15 && values.every((v, i) => v === values[0] + i);
  if (consecutive && values.length >= 3 && values.length === cards.length) {
    if (variant === "north" && cards.some((card) => suit(card) !== suit(high)))
      throw new Error("Sảnh miền Bắc phải cùng chất.");
    return result("straight");
  }
  if (
    variant === "south" &&
    consecutive &&
    values.length >= 3 &&
    [...counts.values()].every((n) => n === 2)
  )
    return result("pairRun");
  throw new Error("Các lá đã chọn không tạo thành bộ hợp lệ.");
}

const chopRules: Record<string, readonly string[]> = {
  pairRun3: ["two"],
  quad: ["two", "twoPair", "pairRun3"],
  pairRun4: ["two", "twoPair", "pairRun3", "quad"],
};
const chopKind = (combination: Combination) => {
  if (combination.kind === "pairRun")
    return "pairRun" + combination.cards.length / 2;
  if (value(combination.high) === 15 && combination.kind === "single")
    return "two";
  if (value(combination.high) === 15 && combination.kind === "pair")
    return "twoPair";
  return combination.kind;
};
export function canChop(
  next: Combination,
  previous: Combination,
  rules: TienLenRules,
) {
  const a = chopKind(next),
    b = chopKind(previous);
  if (rules.variant === "north")
    return (
      a === "quad" &&
      (b === "two" || (rules.quadCutsPair === true && b === "twoPair"))
    );
  if (a === "pairRun3" && rules.chopTriplePairs === false) return false;
  if (a === "quad" && rules.chopQuad === false) return false;
  if (a === "pairRun4" && rules.chopFourPairs === false) return false;
  return chopRules[a]?.includes(b) === true;
}

export function compareCombination(
  next: Combination,
  previous: Combination,
  rules: TienLenRules,
) {
  if (canChop(next, previous, rules)) return true;
  if (
    next.kind !== previous.kind ||
    next.cards.length !== previous.cards.length
  )
    return false;
  if (rules.variant === "south")
    return compareCards(next.high, previous.high) > 0;
  const a = value(next.high),
    b = value(previous.high);
  switch (next.kind) {
    case "single":
      return (
        (a === 15 || suit(next.high) === suit(previous.high)) &&
        compareCards(next.high, previous.high) > 0
      );
    case "pair":
      return (
        (color(next.high) === color(previous.high) ||
          (a === 15 && rules.crossColorTwos === true)) &&
        (a > b ||
          (a === b && a === 15 && compareCards(next.high, previous.high) > 0))
      );
    case "straight":
      return suit(next.high) === suit(previous.high) && a > b;
    case "triple":
      return (
        (rules.looseTriples === true ||
          next.cards.every(
            (card, i) => suit(card) === suit(previous.cards[i]),
          )) &&
        a > b
      );
    case "quad":
      return a > b;
    case "pairRun":
      return false;
  }
}

export function instantWin(cards: readonly Card[], enabled: readonly string[]) {
  const counts = new Map<number, number>();
  for (const card of cards)
    counts.set(value(card), (counts.get(value(card)) ?? 0) + 1);
  let consecutivePairs = 0,
    longest = 0;
  for (let n = 3; n <= 14; n++) {
    consecutivePairs = (counts.get(n) ?? 0) >= 2 ? consecutivePairs + 1 : 0;
    longest = Math.max(longest, consecutivePairs);
  }
  const matches: Record<string, boolean> = {
    fourTwos: counts.get(15) === 4,
    sixPairs:
      [...counts.values()].reduce(
        (sum, count) => sum + Math.floor(count / 2),
        0,
      ) >= 6,
    sixConsecutivePairs: longest >= 6,
    fiveConsecutivePairs: longest >= 5,
    dragon: Array.from({ length: 12 }, (_, i) => i + 3).every((n) =>
      counts.has(n),
    ),
  };
  return enabled.find((rule) => matches[rule]);
}
