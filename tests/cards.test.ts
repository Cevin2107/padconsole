import { describe, expect, it } from "vitest";
import { deal, shuffledDeck } from "../packages/cards/deck";
import {
  bestHand,
  compareHands,
  partitionPots,
} from "../packages/cards/holdem";
import {
  createPoker,
  playPoker,
  pokerOptions,
} from "../packages/cards/poker-round";
import {
  canChop,
  classifyCombination,
  compareCombination,
} from "../packages/cards/tien-len";
import { createClimb, playClimb } from "../packages/cards/tien-len-round";
import { canDefend, createTan, playTan } from "../packages/cards/tan";
import {
  acceptCardMove,
  expireCardTurn,
  privateCards,
  publicCards,
  nextCards,
  playCardBotTurn,
} from "../apps/server/cards";
import {
  climbBotMove,
  pokerBotMove,
  tanBotMove,
} from "../apps/server/card-bots";
import type { CardSettings } from "../packages/cards/protocol";

const card = (rank: number, suit = 0) => (rank - 2) * 4 + suit;
const deck = () => Array.from({ length: 52 }, (_, i) => i);
const settings: CardSettings = {
  game: "poker-holdem",
  rounds: 1,
  timer: 0,
  reverse: false,
  hints: true,
  animated: true,
  sound: true,
  chips: 1000,
  blind: 5,
  bigBlind: 10,
  show: false,
  instant: [],
  finishEarly: false,
  countCards: false,
  penaltyTwo: 0,
  penaltyShutout: 0,
  penaltyQuad: 0,
  bonusThree: 0,
  penaltyPass: 0,
  chopTriplePairs: true,
  chopQuad: true,
  chopFourPairs: true,
  noFinalTwo: false,
  crossColorTwos: false,
  quadCutsPair: false,
  looseTriples: false,
  outOfTurnFourPairs: false,
  limit: 8,
  multiple: false,
  addOnTake: false,
};
describe("card engines", () => {
  it("uses legal bot turns through a full deal in each card game", () => {
    for (const game of [
      "poker-holdem",
      "tien-len-south",
      "tien-len-north",
      "vietnamese-tan",
    ] as const) {
      const match = nextCards(
        { ...settings, game, multiple: true, addOnTake: true },
        [0, 1],
      )!;
      while (!match.mode.state.done && match.revision < 600) {
        expect(playCardBotTurn(match)).toBe(true);
      }
      expect(match.mode.state.done, game).toBe(true);
      expect(match.revision).toBeGreaterThan(0);
      expect(playCardBotTurn(match)).toBe(false);
    }
  });
  it("chooses a strong poker raise, a legal opening combination and a low-cost Tấn defense", () => {
    const poker = createPoker(deck(), [0, 1], { 0: 100, 1: 100 }, 0, 5, 10);
    poker.hands[poker.actor] = [card(14), card(14, 1)];
    expect(pokerBotMove(poker, poker.actor)).toMatchObject({
      move: "raise",
      amount: 20,
    });

    const climb = createClimb(deck(), [0, 1], {
      ...settings,
      variant: "south",
    });
    climb.hands[climb.actor] = [card(3), card(4), card(5), card(14)];
    climb.opening = card(3);
    expect(climbBotMove(climb, climb.actor)).toEqual({
      move: "play",
      cards: [card(3), card(4), card(5)],
    });

    const tan = createTan(deck(), [0, 1], 0, {
      limit: 8,
      multiple: true,
      addOnTake: true,
    });
    tan.trump = card(4, 3);
    tan.hands[0] = [card(6)];
    tan.hands[1] = [card(8), card(7), card(3, 3)];
    playTan(tan, 0, "attack", [card(6)]);
    expect(tanBotMove(tan, 1)).toEqual({
      move: "defend",
      cards: [card(7)],
      target: tan.slots[0].id,
    });
  });
  it("draws without duplicates or missing cards", () => {
    const pile = shuffledDeck();
    const hands = deal(pile, [0, 1, 2, 3, 4, 5], 8);
    expect(
      [...Object.values(hands).flat(), ...pile].sort((a, b) => a - b),
    ).toEqual(deck());
  });
  it("ranks each poker hand category, wheel and kickers", () => {
    const c = card;
    const fixtures = [
      [c(14), c(13, 1), c(9), c(5), c(2)],
      [c(14), c(14, 1), c(9), c(5), c(2)],
      [c(14), c(14, 1), c(9), c(9, 1), c(2)],
      [c(14), c(14, 1), c(14, 2), c(5), c(2)],
      [c(14), c(5, 1), c(4), c(3), c(2)],
      [c(14), c(12), c(9), c(5), c(2)],
      [c(14), c(14, 1), c(14, 2), c(5), c(5, 1)],
      [c(14), c(14, 1), c(14, 2), c(14, 3), c(5)],
      [c(14), c(5), c(4), c(3), c(2)],
      [c(14), c(13), c(12), c(11), c(10)],
    ];
    expect(fixtures.map((cards) => bestHand(cards).value[0])).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
    ]);
    expect(bestHand(fixtures[4]).value).toEqual([4, 5]);
    expect(
      compareHands(
        bestHand(fixtures[1]).value,
        bestHand([c(14), c(14, 1), c(8), c(5), c(2)]).value,
      ),
    ).toBeGreaterThan(0);
    expect(bestHand([c(12), c(13), c(14), c(2), c(3, 1)]).value[0]).toBe(0);
    expect(bestHand([...fixtures[9], c(2), c(3)]).cards).toEqual(fixtures[9]);
  });
  it("partitions multiple side pots and returns uncalled chips", () => {
    const players = [100, 200, 300, 300].map((paid, id) => ({
      id,
      paid,
      folded: id === 1,
    }));
    expect(partitionPots(players).pots).toEqual([
      { amount: 400, eligible: [0, 2, 3] },
      { amount: 300, eligible: [2, 3] },
      { amount: 200, eligible: [2, 3] },
    ]);
    players[3].paid = 400;
    expect(partitionPots(players).refunds).toEqual({ 3: 100 });
  });
  it("plays heads-up order through showdown and refunds uncalled raises", () => {
    const round = createPoker(deck(), [0, 1], { 0: 100, 1: 100 }, 0, 5, 10);
    expect(round.actor).toBe(0);
    expect(() => playPoker(round, 0, "raise", 19)).toThrow();
    playPoker(round, 0, "call");
    expect(pokerOptions(round, 1)?.call).toBe(0);
    playPoker(round, 1, "check");
    expect([round.actor, round.board.length]).toEqual([1, 3]);
    for (let n = 0; n < 3; n++) {
      playPoker(round, 1, "check");
      playPoker(round, 0, "check");
    }
    expect([round.done, round.board.length, round.burned.length]).toEqual([
      true,
      5,
      3,
    ]);
    expect(round.players.reduce((sum, p) => sum + p.stack, 0)).toBe(200);
    const fold = createPoker(deck(), [0, 1], { 0: 100, 1: 100 }, 0, 5, 10);
    playPoker(fold, 0, "raise", 50);
    playPoker(fold, 1, "fold");
    expect(fold.players.map((p) => p.stack)).toEqual([110, 90]);
    expect(fold.board).toHaveLength(0);
  });
  it("reopens raises after cumulative, but not individual, short all-ins", () => {
    const round = createPoker(
      deck(),
      [0, 1, 2, 3, 4],
      { 0: 100, 1: 100, 2: 100, 3: 15, 4: 20 },
      2,
      5,
      10,
    );
    playPoker(round, 0, "call");
    playPoker(round, 1, "call");
    playPoker(round, 2, "call");
    playPoker(round, 3, "all-in");
    playPoker(round, 4, "all-in");
    expect(pokerOptions(round, 0)).toMatchObject({ canRaise: true, min: 30 });
    const noReopen = createPoker(
      deck(),
      [0, 1, 2, 3],
      { 0: 100, 1: 100, 2: 100, 3: 15 },
      1,
      5,
      10,
    );
    playPoker(noReopen, 0, "call");
    playPoker(noReopen, 1, "call");
    playPoker(noReopen, 2, "call");
    playPoker(noReopen, 3, "all-in");
    expect(pokerOptions(noReopen, 0)?.canRaise).toBe(false);
  });
  it("enforces North/South combinations and chop table", () => {
    const c = card;
    const both = [c(8), c(8, 3)];
    expect(classifyCombination(both, "south").kind).toBe("pair");
    expect(() => classifyCombination(both, "north")).toThrow("cùng màu");
    expect(() => classifyCombination([c(3), c(4), c(5, 1)], "north")).toThrow(
      "cùng chất",
    );
    expect(() => classifyCombination([c(13), c(14), c(2)], "south")).toThrow();
    const single = (n: number, s: number) =>
      classifyCombination([c(n, s)], "north");
    expect(
      compareCombination(single(14, 3), single(7, 0), { variant: "north" }),
    ).toBe(false);
    expect(
      compareCombination(single(2, 3), single(7, 0), { variant: "north" }),
    ).toBe(true);
    expect(
      canChop(
        classifyCombination(
          [0, 1, 2, 3].map((s) => c(9, s)),
          "south",
        ),
        single(2, 3),
        { variant: "south" },
      ),
    ).toBe(true);
  });
  it("keeps passed climbers out until the table clears", () => {
    const s = createClimb(deck(), [0, 1, 2], {
      variant: "south",
      finishEarly: false,
      noFinalTwo: false,
      instant: [],
    });
    const first = s.actor;
    playClimb(s, first, [s.opening!]);
    const skipped = s.actor;
    playClimb(s, skipped, null);
    const third = s.actor;
    expect(() => playClimb(s, skipped, [s.hands[skipped][0]])).toThrow();
    playClimb(s, third, null);
    expect(s.actor).toBe(first);
    expect(s.table).toBeUndefined();
    expect(s.passed.size).toBe(0);
  });
  it("keeps Tan slots after defense and draws the trump last", () => {
    const fixture = deck();
    [fixture[5], fixture[6]] = [fixture[6], fixture[5]];
    const s = createTan(fixture, [0, 1], 0, {
      limit: 8,
      multiple: false,
      addOnTake: false,
    });
    const a = s.hands[0].find((card) =>
      s.hands[1].some((d) => canDefend(card, d, s.trump % 4)),
    )!;
    const d = s.hands[1].find((card) => canDefend(a, card, s.trump % 4))!;
    playTan(s, 0, "attack", [a]);
    expect(() => playTan(s, 1, "defend", [d], 999)).toThrow();
    playTan(s, 1, "defend", [d], s.slots[0].id);
    expect(s.slots[0].defense).toBe(d);
    expect(s.actor).toBe(0);
    playTan(s, 0, "pass", []);
    expect(s.discarded).toEqual([a, d]);
    expect(s.attacker).toBe(1);
    expect(s.deck.at(-1)).toBe(s.trump);
    expect(
      [...Object.values(s.hands).flat(), ...s.discarded, ...s.deck].sort(
        (a, b) => a - b,
      ),
    ).toEqual(deck());
  });
  it("publishes no hidden hands and rejects stale and duplicate actions", () => {
    const match = nextCards(settings, [0, 1])!;
    expect(publicCards(match)).not.toHaveProperty("hands");
    expect(publicCards(match)).not.toHaveProperty("deck");
    expect(publicCards(match).players.every((p) => p.shown === undefined)).toBe(
      true,
    );
    const first = privateCards(match, 0)!;
    expect(first.cards).toHaveLength(2);
    expect(
      first.cards.some((c) => privateCards(match, 1)!.cards.includes(c)),
    ).toBe(false);
    const action = {
      round: first.round,
      revision: first.revision,
      actionId: "fixture",
      move: "call" as const,
      cards: [],
    };
    acceptCardMove(match, 0, action);
    expect(() => acceptCardMove(match, 0, action)).toThrow("đã thay đổi");
    expect(() => acceptCardMove(match, 0, { ...action, revision: 1 })).toThrow(
      "đã được xử lý",
    );
  });
  it("splits a board-only royal flush, keeps folded hands hidden and conserves chips", () => {
    const fixedFront = [
      0,
      1,
      4,
      5,
      8,
      card(10),
      card(11),
      card(12),
      9,
      card(13),
      12,
      card(14),
    ];
    const fixed = [
      ...fixedFront,
      ...deck().filter((id) => !fixedFront.includes(id)),
    ];
    const s = createPoker(fixed, [0, 1], { 0: 100, 1: 100 }, 0, 5, 10);
    playPoker(s, 0, "all-in");
    playPoker(s, 1, "call");
    expect(s.board).toEqual([10, 11, 12, 13, 14].map((n) => card(n)));
    expect(s.showdown[0].cards).toEqual(s.board);
    expect(s.showdown[1].cards).toEqual(s.board);
    expect(s.won).toEqual({ 0: 100, 1: 100 });
    expect(s.players.map((p) => p.stack)).toEqual([100, 100]);
  });
  it("uses check or fold on timeout depending on the amount to call", () => {
    const match = nextCards(settings, [0, 1])!;
    match.deadline = Date.now() - 100;
    expect(expireCardTurn(match)).toBe(true);
    expect(publicCards(match).history[0].label).toBe("Fold");
    expect(publicCards(match).done).toBe(true);
    const another = nextCards(settings, [0, 1])!;
    acceptCardMove(another, 0, {
      round: another.round,
      revision: 0,
      actionId: "call",
      move: "call",
      cards: [],
    });
    another.deadline = Date.now() - 100;
    expect(expireCardTurn(another)).toBe(true);
    expect(publicCards(another).history[1].label).toBe("Check");
    expect(publicCards(another).phase).toBe("Flop");
  });
  it("includes already defended cards when a Tan defender takes the bout", () => {
    const deck = shuffledDeck();
    const s = createTan(deck, [0, 1, 2, 3, 4, 5], 0, {
      limit: 8,
      multiple: true,
      addOnTake: false,
    });
    Object.assign(s, {
      actor: 1,
      slots: [
        {
          id: 52,
          card: s.hands[0].shift()!,
          by: 0,
          defense: s.hands[1].shift()!,
        },
        { id: 53, card: s.hands[0].shift()!, by: 0, defense: null },
      ],
    });
    const old = s.slots.flatMap(({ card, defense }) =>
      defense === null ? [card] : [card, defense],
    );
    playTan(s, 1, "take", []);
    expect(s.hands[1]).toEqual(expect.arrayContaining(old));
    expect(s.attacker).toBe(2);
    expect(s.discarded).toEqual([]);
    expect(s.resolved?.taker).toBe(1);
    expect(
      [...Object.values(s.hands).flat(), ...s.deck].sort((a, b) => a - b),
    ).toEqual(Array.from({ length: 52 }, (_, id) => id));
  });
  it.each([2, 4, 6])(
    "finishes a fixture-driven Tấn match with %i seats",
    (n) => {
      const fixture = deck().sort(
        (a, b) => (((a + 1) * 17) % 53) - (((b + 1) * 17) % 53),
      );
      const s = createTan(
        fixture,
        Array.from({ length: n }, (_, i) => i),
        0,
        { limit: 8, multiple: false, addOnTake: true },
      );
      for (let turn = 0; turn < 1000 && !s.done; turn++) {
        const id = s.actor;
        const hand = s.hands[id].slice().sort((a, b) => a - b);
        if (!s.slots.length) playTan(s, id, "attack", [hand[0]]);
        else if (id === s.defender) {
          const slot = s.slots.find((slot) => slot.defense === null)!;
          const reply = hand.find((c) => canDefend(slot.card, c, s.trump % 4));
          if (reply === undefined) playTan(s, id, "take", []);
          else playTan(s, id, "defend", [reply], slot.id);
        } else {
          const ranks = s.slots.flatMap(({ card, defense }) =>
            defense === null ? [card >> 2] : [card >> 2, defense >> 2],
          );
          const attack = hand.find((c) => ranks.includes(c >> 2));
          if (attack === undefined) playTan(s, id, "pass", []);
          else playTan(s, id, "attack", [attack]);
        }
        const inPlay = s.slots.flatMap(({ card, defense }) =>
          defense === null ? [card] : [card, defense],
        );
        expect(
          [
            ...s.deck,
            ...Object.values(s.hands).flat(),
            ...inPlay,
            ...s.discarded,
          ].sort((a, b) => a - b),
        ).toEqual(deck());
      }
      expect(s.done).toBe(true);
      expect(s.deck).toHaveLength(0);
      expect(s.finished.length).toBeGreaterThanOrEqual(n - 1);
    },
  );
});
