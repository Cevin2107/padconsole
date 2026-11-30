export const suits = ["♠", "♣", "♦", "♥"] as const;
export const ranks = [
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "10",
  "J",
  "Q",
  "K",
  "A",
] as const;
export type Card = number;
export const rank = (card: Card) => 2 + Math.floor(card / 4);
export const suit = (card: Card) => card % 4;
export const cardLabel = (card: Card) =>
  ranks[rank(card) - 2] + suits[suit(card)];

function uniform(bound: number) {
  const value = new Uint32Array(1);
  const limit = 2 ** 32 - (2 ** 32 % bound);
  do crypto.getRandomValues(value);
  while (value[0] >= limit);
  return value[0] % bound;
}

export function shuffledDeck() {
  const cards = Array.from({ length: 52 }, (_, id) => id);
  for (let i = cards.length - 1; i > 0; i--) {
    const j = uniform(i + 1);
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function deal(deck: Card[], seats: readonly number[], count: number) {
  if (
    new Set(seats).size !== seats.length ||
    count * seats.length > deck.length
  )
    throw new Error("Không đủ bài để chia.");
  const hands = Object.fromEntries(seats.map((id) => [id, [] as Card[]]));
  for (let i = 0; i < count; i++)
    for (const seat of seats) hands[seat].push(deck.shift()!);
  return hands;
}
