import { cardLabel, rank, shuffledDeck } from "../../packages/cards/deck";
import { partitionPots } from "../../packages/cards/holdem";
import {
  createPoker,
  playPoker,
  pokerOptions,
} from "../../packages/cards/poker-round";
import { createClimb, playClimb } from "../../packages/cards/tien-len-round";
import { createTan, playTan } from "../../packages/cards/tan";
import { climbBotMove, pokerBotMove, tanBotMove } from "./card-bots";
import type {
  CardAction,
  CardSettings,
  PrivateCards,
  PublicCards,
} from "../../packages/cards/protocol";

const labels = {
  play: "Đánh",
  pass: "Bỏ lượt",
  fold: "Fold",
  check: "Check",
  call: "Call",
  raise: "Tăng chip",
  "all-in": "All-in",
  attack: "Tấn",
  defend: "Đỡ",
  take: "Ôm bài",
};
const combinations = {
  single: "Bài lẻ",
  pair: "Đôi",
  triple: "Sám cô",
  quad: "Tứ quý",
  straight: "Sảnh",
  pairRun: "Đôi thông",
};
type Mode =
  | { type: "poker"; state: ReturnType<typeof createPoker> }
  | { type: "climb"; state: ReturnType<typeof createClimb> }
  | { type: "tan"; state: ReturnType<typeof createTan> };
export interface CardMatch {
  mode: Mode;
  round: string;
  revision: number;
  deadline: number;
  settings: CardSettings;
  seen: Map<number, Set<string>>;
  history: PublicCards["history"];
}

export function nextCards(
  settings: CardSettings,
  ids: number[],
  previous?: CardMatch,
): CardMatch | undefined {
  const deck = shuffledDeck();
  const seats = settings.reverse ? [...ids].reverse() : ids;
  let mode: Mode;
  if (settings.game === "poker-holdem") {
    const prior =
      previous?.mode.type === "poker" ? previous.mode.state : undefined;
    const stacks = Object.fromEntries(
      seats.map((id) => [
        id,
        prior
          ? (prior.players.find((p) => p.id === id)?.stack ?? 0)
          : settings.chips,
      ]),
    );
    if (seats.filter((id) => stacks[id] > 0).length < 2) return;
    const start = prior ? seats.indexOf(prior.dealer) + 1 : 0;
    const dealer = [...seats.slice(start), ...seats.slice(0, start)].find(
      (id) => stacks[id] > 0,
    )!;
    mode = {
      type: "poker",
      state: createPoker(
        deck,
        seats,
        stacks,
        dealer,
        settings.blind,
        settings.bigBlind,
      ),
    };
  } else if (settings.game === "vietnamese-tan") {
    const prior =
      previous?.mode.type === "tan" ? previous.mode.state.loser : undefined;
    const index = crypto.getRandomValues(new Uint32Array(1))[0] % seats.length;
    mode = {
      type: "tan",
      state: createTan(deck, seats, prior ?? seats[index], settings),
    };
  } else {
    const prior =
      previous?.mode.type === "climb"
        ? previous.mode.state.winners[0]
        : undefined;
    mode = {
      type: "climb",
      state: createClimb(
        deck,
        seats,
        {
          ...settings,
          finishEarly: settings.finishEarly || settings.countCards,
          variant: settings.game === "tien-len-north" ? "north" : "south",
        },
        prior,
      ),
    };
  }
  return {
    mode,
    round: crypto.randomUUID(),
    revision: 0,
    deadline: deadline(settings),
    settings,
    seen: new Map(),
    history: [],
  };
}

const deadline = (settings: CardSettings) =>
  settings.timer ? Date.now() + settings.timer * 1000 : 0;
export function acceptCardMove(
  match: CardMatch,
  id: number,
  action: CardAction,
  timed = false,
) {
  const { mode, seen } = match;
  const previousChops = mode.type === "climb" ? mode.state.chops : 0;
  const { round, revision, actionId, move, cards, target, amount } = action;
  if (round !== match.round || revision !== match.revision)
    throw new Error("Lượt này đã thay đổi. Hãy thử lại.");
  if (seen.get(id)?.has(actionId)) throw new Error("Thao tác đã được xử lý.");
  if (!timed && match.deadline && Date.now() >= match.deadline)
    throw new Error("Đã hết thời gian lượt này.");
  if (
    mode.type === "poker" &&
    (move === "fold" ||
      move === "check" ||
      move === "call" ||
      move === "raise" ||
      move === "all-in")
  )
    playPoker(mode.state, id, move, amount);
  else if (mode.type === "climb" && (move === "play" || move === "pass"))
    playClimb(mode.state, id, move === "pass" ? null : cards);
  else if (
    mode.type === "tan" &&
    (move === "attack" ||
      move === "defend" ||
      move === "pass" ||
      move === "take")
  )
    playTan(mode.state, id, move, cards, target);
  else throw new Error("Thao tác không hợp lệ cho trò chơi này.");
  if (!seen.has(id)) seen.set(id, new Set());
  seen.get(id)!.add(actionId);
  match.revision++;
  match.deadline = deadline(match.settings);
  const text =
    move === "play" || move === "attack" || move === "defend"
      ? " " + cards.map(cardLabel).join(" ")
      : "";
  match.history = [
    ...match.history.slice(-5),
    {
      id,
      label:
        (mode.type === "climb" && mode.state.chops > previousChops
          ? "Chặt"
          : labels[move]) + text,
    },
  ];
}

export function playCardBotTurn(match: CardMatch) {
  const { mode, round, revision } = match;
  if (mode.state.done) return false;
  const id = mode.state.actor;
  const move = mode.type === "poker" ? pokerBotMove(mode.state, id)
    : mode.type === "climb" ? climbBotMove(mode.state, id) : tanBotMove(mode.state, id);
  acceptCardMove(match, id, { round, revision, actionId: `bot-${revision}`, ...move }, true);
  return true;
}

export function expireCardTurn(match: CardMatch, absent = false) {
  const { mode, revision, round } = match;
  if (
    mode.state.done ||
    (!absent && (!match.deadline || Date.now() < match.deadline))
  )
    return false;
  const id = mode.state.actor;
  let move: CardAction["move"] = "pass",
    cards: number[] = [];
  if (mode.type === "poker")
    move = pokerOptions(mode.state, id)?.call ? "fold" : "check";
  if (mode.type === "climb" && !mode.state.table) {
    move = "play";
    cards = [
      mode.state.opening ??
        mode.state.hands[id].find((card) => rank(card) !== 2) ??
        mode.state.hands[id][0],
    ];
  }
  if (mode.type === "tan") {
    const { defender, slots, hands } = mode.state;
    if (id === defender) move = "take";
    else if (!slots.length) {
      move = "attack";
      cards = [hands[id][0]];
    }
  }
  acceptCardMove(
    match,
    id,
    { round, revision, actionId: "timeout-" + revision, move, cards },
    true,
  );
  return true;
}

export function publicCards(match: CardMatch): PublicCards {
  const { mode, round, revision, deadline, history } = match;
  const base = {
    round,
    revision,
    deadline,
    history,
    actor: mode.state.done ? -1 : mode.state.actor,
    done: mode.state.done,
  };
  if (mode.type === "poker") {
    const s = mode.state;
    return {
      ...base,
      phase: s.done
        ? Object.keys(s.showdown).length
          ? "Showdown"
          : "Đã chốt pot"
        : ["Pre-flop", "Flop", "Turn", "River"][s.street],
      board: s.board,
      players: s.players.map((p) => ({
        id: p.id,
        count: 2,
        stack: p.stack,
        bet: s.done ? 0 : p.bet,
        folded: p.folded,
        won: s.won[p.id],
        handName: s.showdown[p.id]?.name,
        ...(match.settings.show && s.showdown[p.id]
          ? { shown: s.hands[p.id], best: s.showdown[p.id].cards }
          : {}),
      })),
      poker: {
        dealer: s.dealer,
        sb: s.sb,
        bb: s.bb,
        pots: (s.done ? s.settledPots : partitionPots(s.players).pots).map(
          (pot) => pot.amount,
        ),
      },
    };
  }
  if (mode.type === "tan") {
    const s = mode.state;
    return {
      ...base,
      phase: s.done
        ? s.loser === undefined
          ? "Hòa · Không có người thua"
          : "Đã kết thúc lượt tấn"
        : s.taking
          ? "Tấn bồi khi ôm"
          : !s.slots.length
            ? "Mở lượt tấn"
            : s.actor === s.defender
              ? "Đang đỡ"
              : "Tấn thêm",
      board: [],
      players: s.seats.map((id) => ({
        id,
        count: s.hands[id].length,
        place: s.finished.includes(id)
          ? s.finished.indexOf(id) + 1
          : s.loser === id
            ? s.seats.length
            : undefined,
      })),
      tan: {
        attacker: s.attacker,
        defender: s.defender,
        trump: s.trump,
        deck: s.deck.length,
        discard: s.discarded.length,
        max: s.max,
        ranks: [
          ...new Set(
            s.slots.flatMap(({ card, defense }) =>
              defense === null ? [rank(card)] : [rank(card), rank(defense)],
            ),
          ),
        ],
        slots: s.slots,
        resolved: s.resolved,
      },
    };
  }
  const s = mode.state;
  const table = s.table
    ? combinations[s.table.kind] + " · " + s.table.cards.length + " lá"
    : "Vòng mới";
  const results: NonNullable<PublicCards["results"]> = [];
  if (s.done && s.winners.length === 1) {
    const winner = s.winners[0];
    let pool = 0;
    for (const id of s.seats) {
      const hand = s.hands[id];
      if (id === winner || hand.length === 0) continue;
      const twos = hand.filter((card) => rank(card) === 2).length;
      const quads = Array.from({ length: 12 }, (_, i) => i + 3).filter(
        (n) => hand.filter((card) => rank(card) === n).length === 4,
      ).length;
      const shutout = !s.played.has(id) && s.played.size > 0;
      const rules = [
        [match.settings.countCards ? hand.length : 0, "Đếm lá"],
        [twos * match.settings.penaltyTwo, "Thối heo"],
        [quads * match.settings.penaltyQuad, "Thối tứ quý"],
        [shutout ? match.settings.penaltyShutout : 0, "Cóng"],
        [
          s.finishesWithThree !== undefined ? match.settings.bonusThree : 0,
          "Kết 3 bích",
        ],
        [s.compensates === id ? match.settings.penaltyPass : 0, "Đền bài"],
      ] as const;
      for (const [points, note] of rules) {
        if (!points) continue;
        pool += points;
        results.push({ id, points: -points, note });
      }
    }
    if (pool)
      results.push({ id: winner, points: pool, note: "Điểm từ luật phụ" });
  }
  return {
    ...base,
    results,
    phase: s.winners.length > 1 ? "Đồng thắng tới trắng" : table,
    board: s.table?.cards ?? [],
    players: s.seats.map((id) => ({
      id,
      count: s.hands[id].length,
      folded: s.passed.has(id),
      place: s.winners.includes(id)
        ? 1
        : s.finished.includes(id)
          ? s.finished.indexOf(id) + 1
          : undefined,
    })),
  };
}

export function privateCards(
  match: CardMatch,
  id: number,
): PrivateCards | undefined {
  const cards = match.mode.state.hands[id];
  if (!cards) return;
  return {
    round: match.round,
    revision: match.revision,
    cards,
    opening:
      match.mode.type === "climb" && match.mode.state.actor === id
        ? match.mode.state.opening
        : undefined,
    options:
      match.mode.type === "poker"
        ? pokerOptions(match.mode.state, id)
        : undefined,
  };
}
