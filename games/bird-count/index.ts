import type { Module } from "../../packages/shared/model";

export const birdCount: Module = {
  id: "bird-count",
  title: "Bird Count",
  description: "Đếm đàn chim trên đồng cỏ và chốt đáp án trước cả nhóm.",
  icon: "bird-count",
  action: "COUNT",
  min: 2,
  max: 8,
  seconds: 32,
  playerCollision: false,
  init() {},
  update() {},
  rank: () => 0,
};

export const regularRounds = 10;
export const birdRanges = [
  [3, 6],
  [6, 10],
  [10, 15],
  [15, 20],
  [20, 30],
] as const;
export type Bird = { x: number; z: number; seed: number };
export type Flock = {
  key: string;
  birds: Bird[];
  props: (Bird & { animal?: "dog" | "cat" })[];
  tier: number;
};
export type Entry = {
  id: number;
  count: number;
  points: number;
  correctTicks?: number;
  at?: number;
  correct?: boolean;
};
export type BirdView = {
  key: string;
  round: number;
  stage: "ready" | "count" | "reveal" | "final";
  elapsed: number;
  left: number;
  entries: Entry[];
  ranks: number[];
  answer?: number;
  winner?: number;
  eligible: number[];
};
export type BirdMatch = {
  view: BirdView;
  flock: Flock;
  bots: Map<number, { guess: number; time: number }>;
};

export function createBirdRound(
  key: string,
  round: number,
  entries: Entry[],
  eligible: number[],
  random: () => number,
  botIds: number[] = [],
): BirdMatch {
  const tier = Math.min(4, Math.floor((round - 1) / 2));
  const [min, max] = birdRanges[tier];
  const total = min + Math.floor(random() * (max - min + 1));
  let seed = Math.floor(random() * 0x100000000);
  const scatter = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 0x100000000;
  const position = () => ({
    x: (scatter() - 0.5) * 16.2,
    z: (scatter() - 0.5) * 9.6,
    seed: scatter() * 100,
  });
  const birds: Bird[] = [];
  function spaced(existing: Bird[], gap: number) {
    let best = position(),
      distance = -1;
    for (let attempt = 0; attempt < 100; attempt++) {
      const candidate = position();
      const nearest = Math.min(
        ...existing.map((b) =>
          Math.hypot(candidate.x - b.x, candidate.z - b.z),
        ),
      );
      if (nearest >= gap) return candidate;
      if (nearest > distance) {
        best = candidate;
        distance = nearest;
      }
    }
    return best;
  }
  for (let i = 0; i < total; i++) birds.push(spaced(birds, 1.75));
  const props: Flock["props"] = [];
  const decoys = tier < 3 ? 0 : Math.floor(scatter() * (tier === 4 ? 4 : 3));
  for (let i = 0; i < (tier < 2 ? 0 : (tier - 1) * 6); i++) {
    const animal = i < decoys ? (scatter() < 0.5 ? "dog" : "cat") : undefined;
    props.push({
      ...spaced([...birds, ...props], animal ? 1.7 : 0.52),
      animal,
    });
  }
  const bots = new Map(
    botIds.map((id) => [
      id,
      {
        guess: Math.max(
          1,
          total +
            (random() < 0.24 + tier * 0.1 ? (random() < 0.5 ? -1 : 1) : 0),
        ),
        time: 4.8 + total * 0.42 + random() * 6,
      },
    ]),
  );
  return {
    flock: { key, birds, props, tier },
    bots,
    view: {
      key,
      round,
      stage: "ready",
      left: 3,
      elapsed: 0,
      entries: entries.map(({ id, points, correctTicks }) => ({
        id,
        points,
        correctTicks,
        count: 0,
      })),
      ranks: [],
      eligible,
    },
  };
}

export function rankBirdRound(entries: Entry[]) {
  return entries
    .slice()
    .sort(
      (a, b) =>
        Number(!!b.correct) - Number(!!a.correct) ||
        Number(b.at !== undefined) - Number(a.at !== undefined) ||
        (a.at ?? Infinity) - (b.at ?? Infinity) ||
        a.id - b.id,
    )
    .map((entry) => entry.id);
}

function reveal(match: BirdMatch) {
  const v = match.view;
  v.answer = match.flock.birds.length;
  const eligible = v.entries.filter((e) => v.eligible.includes(e.id));
  for (const entry of eligible) {
    if (entry.at === undefined) continue;
    entry.correct = entry.count === v.answer;
    if (entry.correct) {
      entry.points++;
      entry.correctTicks =
        (entry.correctTicks ?? 0) + Math.round(entry.at * 60);
    }
  }
  v.ranks = rankBirdRound(eligible);
  v.winner = eligible.find((e) => e.id === v.ranks[0] && e.correct)?.id;
  v.stage = "reveal";
  v.left = 3;
}

export function birdAction(
  match: BirdMatch,
  id: number,
  count: number,
  confirm: boolean,
) {
  const v = match.view;
  const entry = v.entries.find((item) => item.id === id);
  if (
    v.stage !== "count" ||
    !entry ||
    entry.at !== undefined ||
    !v.eligible.includes(id) ||
    !Number.isInteger(count) ||
    count < entry.count ||
    count > 60 ||
    (!confirm && count === entry.count)
  )
    return false;
  entry.count = count;
  if (!confirm) return true;
  entry.at = v.elapsed;
  if (v.entries.every((e) => !v.eligible.includes(e.id) || e.at !== undefined))
    reveal(match);
  return true;
}

export function advanceBird(match: BirdMatch, dt: number) {
  const v = match.view;
  if (v.stage === "final") return;
  v.left = Math.max(0, v.left - dt);
  if (v.stage === "ready" && v.left <= 1e-6) {
    v.stage = "count";
  } else if (v.stage === "count") {
    v.elapsed += dt;
    for (const [id, bot] of match.bots) {
      if (!v.eligible.includes(id)) continue;
      const count = Math.floor(bot.guess * Math.min(1, v.elapsed / bot.time));
      if (v.elapsed >= bot.time) birdAction(match, id, bot.guess, true);
      else birdAction(match, id, count, false);
    }
  }
}

export function compareBirdStandings(a: Entry, b: Entry) {
  return b.points - a.points || (a.correctTicks ?? 0) - (b.correctTicks ?? 0);
}

export function birdLeaders(entries: Entry[]) {
  const [top] = [...entries].sort(compareBirdStandings);
  return entries
    .filter((e) => compareBirdStandings(e, top) === 0)
    .map((e) => e.id);
}

export function finishBirdMatch(view: BirdView) {
  if (view.round < regularRounds) return false;
  return (
    view.round > regularRounds ||
    view.entries.every((entry) => entry.points === 0) ||
    birdLeaders(view.entries).length === 1
  );
}
