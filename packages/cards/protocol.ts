import { z } from "zod";
import type { Card } from "./deck";

export const cardSettingsSchema = z
  .object({
    game: z.enum([
      "poker-holdem",
      "tien-len-south",
      "tien-len-north",
      "vietnamese-tan",
    ]),
    rounds: z.number().int().min(1).max(20),
    timer: z.union([z.literal(0), z.literal(15), z.literal(30), z.literal(60)]),
    reverse: z.boolean(),
    hints: z.boolean(),
    animated: z.boolean(),
    sound: z.boolean(),
    chips: z.number().int().min(10).max(100000),
    blind: z.number().int().min(1).max(1000),
    bigBlind: z.number().int().min(2).max(2000).default(10),
    show: z.boolean(),
    instant: z
      .array(
        z.enum([
          "fourTwos",
          "sixPairs",
          "sixConsecutivePairs",
          "fiveConsecutivePairs",
          "dragon",
        ]),
      )
      .max(5),
    finishEarly: z.boolean(),
    countCards: z.boolean().default(false),
    penaltyTwo: z.number().int().min(0).max(30).default(0),
    penaltyShutout: z.number().int().min(0).max(30).default(0),
    penaltyQuad: z.number().int().min(0).max(30).default(0),
    bonusThree: z.number().int().min(0).max(30).default(0),
    penaltyPass: z.number().int().min(0).max(30).default(0),
    chopTriplePairs: z.boolean().default(true),
    chopQuad: z.boolean().default(true),
    chopFourPairs: z.boolean().default(true),
    noFinalTwo: z.boolean(),
    crossColorTwos: z.boolean(),
    quadCutsPair: z.boolean(),
    looseTriples: z.boolean(),
    outOfTurnFourPairs: z.boolean(),
    limit: z.union([z.literal(0), z.literal(6), z.literal(8)]),
    multiple: z.boolean(),
    addOnTake: z.boolean(),
  })
  .strict()
  .refine(
    (s) =>
      s.game !== "poker-holdem" ||
      (s.bigBlind > s.blind && s.bigBlind <= s.chips),
    "Big blind phải lớn hơn small blind và không vượt chip ban đầu.",
  );
export type CardSettings = z.infer<typeof cardSettingsSchema>;
export const cardActionSchema = z
  .object({
    round: z.string().uuid(),
    revision: z.number().int().nonnegative(),
    actionId: z.string().min(1).max(80),
    move: z.enum([
      "play",
      "pass",
      "fold",
      "check",
      "call",
      "raise",
      "all-in",
      "attack",
      "defend",
      "take",
    ]),
    cards: z.array(z.number().int().min(0).max(51)).max(52),
    target: z.number().int().nonnegative().optional(),
    amount: z.number().int().nonnegative().max(1_000_000).optional(),
  })
  .strict();
export type CardAction = z.infer<typeof cardActionSchema>;
export interface PublicCards {
  round: string;
  revision: number;
  actor: number;
  deadline: number;
  done: boolean;
  phase: string;
  board: Card[];
  players: {
    id: number;
    count: number;
    stack?: number;
    bet?: number;
    folded?: boolean;
    place?: number;
    won?: number;
    handName?: string;
    shown?: Card[];
    best?: Card[];
  }[];
  history: { id: number; label: string }[];
  results?: { id: number; points: number; note: string }[];
  poker?: { dealer: number; sb: number; bb: number; pots: number[] };
  tan?: {
    attacker: number;
    defender: number;
    trump: Card;
    deck: number;
    discard: number;
    max: number;
    ranks: number[];
    slots: { id: number; card: Card; by: number; defense: Card | null }[];
    resolved?: { bout: number; cards: Card[]; taker: number | null };
  };
}
export interface PrivateCards {
  round: string;
  revision: number;
  cards: Card[];
  opening?: Card;
  options?: {
    call: number;
    min: number;
    max: number;
    canRaise: boolean;
    stack: number;
  };
}
