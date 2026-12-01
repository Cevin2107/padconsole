import { expect, test } from "vitest";
import {
  collapsePlan,
  fighterDiameter,
  difficulties,
  defaultSettings,
} from "../games/symbol-survival/config";
import {
  center,
  routes,
  supported,
  tileAt,
} from "../games/symbol-survival/grid";
import {
  reveal,
  setupSymbol,
  symbolResults,
  symbolSurvival,
  symbolBot,
} from "../games/symbol-survival";
import { neutral, type Input, type World } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";

function start(count: number, seed = 22) {
  return newWorld(
    Array.from({ length: count }, (_, id) => ({
      id,
      name: "P" + id,
      ready: true,
      online: true,
    })),
    "Đảo nổi",
    seed,
    symbolSurvival,
  );
}
function advance(w: World, ticks = 1, input = new Map<number, Input>()) {
  for (let i = 0; i < ticks; i++) tick(w, symbolSurvival, input);
}

test.each([2, 6, 9, 12])("starts %i players on 40 tiles", (count) => {
  const s = start(count).symbol!;
  expect([s.cols, s.rows, s.tiles.filter(supported).length]).toEqual([
    8, 5, 40,
  ]);
});

test("1,200 seeds follow the collapse and restoration schedule and vary the symbols", () => {
  const levels = Object.keys(difficulties) as (keyof typeof difficulties)[];
  const firstTargets = new Set<number>();
  for (let seed = 0; seed < 1200; seed++) {
    const w = start(2 + (seed % 11), seed);
    setupSymbol(w, {
      ...defaultSettings,
      difficulty: levels[seed % levels.length],
    });
    const s = w.symbol!;
    expect(new Set(s.tiles.map((tile) => tile.x + "," + tile.y)).size).toBe(40);
    reveal(w);
    firstTargets.add(s.target);
    let boardSize = 40;
    let previousTarget = -1;
    for (let round = 1; round <= 4; round++) {
      const { safe: expectedSafe, restore } = collapsePlan[round - 1];
      const active = s.tiles.filter(supported);
      const safe = active.filter((tile) => tile.symbol === s.target);
      expect(active).toHaveLength(boardSize);
      expect(safe).toHaveLength(expectedSafe);
      expect(new Set(active.map((tile) => tile.symbol)).has(2)).toBe(true);
      expect(s.target).not.toBe(previousTarget);
      previousTarget = s.target;

      // Model two finalists reaching the selected tiles and staying supported.
      const players = w.players.filter((p) => p.alive);
      for (const [i, p] of players.entries()) {
        if (i >= 2) {
          p.alive = false;
          p.outAt = w.t;
          continue;
        }
        const reach = routes(s, p, s.duration - 0.18, true);
        const tile = safe.find((tile) => reach.has(tile.id));
        if (!tile && round < 4)
          throw Error("no route in seed " + seed + ", round " + round);
        const dest = tile ?? safe[i % safe.length];
        Object.assign(p, {
          x: dest.x + (i === 0 ? 0.25 : 0.75),
          y: dest.y + 0.5,
        });
      }
      w.t = s.until;
      symbolSurvival.update(w, 1 / 60);
      expect(s.tiles.filter((tile) => tile.state === "falling")).toHaveLength(
        boardSize - expectedSafe,
      );
      expect(restore).toBeLessThanOrEqual(boardSize - expectedSafe);
      w.t = s.until;
      symbolSurvival.update(w, 1 / 60);
      if (round < 4) {
        expect(s.phase).toBe("restoring");
        expect(
          s.tiles.filter((tile) => tile.state === "restoring"),
        ).toHaveLength(restore);
        boardSize = expectedSafe + restore;
        w.t = s.until;
        symbolSurvival.update(w, 1 / 60);
      }
    }
    expect(s.phase).toBe("showdown");
    expect(s.round).toBe(5);
    expect(s.tiles.filter(supported)).toHaveLength(2);
    w.t = s.until;
    symbolSurvival.update(w, 1 / 60);
    expect(s.tiles.filter(supported)).toHaveLength(0);
    expect(
      symbolResults(w)
        .map((p) => p.place)
        .slice(0, 2),
    ).toEqual([1, 1]);
    w.t = s.until + 0.001;
    symbolSurvival.update(w, 1 / 60);
    expect(w.done).toBe(true);
    expect(s.tiles.every((tile) => tile.state === "missing")).toBe(true);
  }
  expect([...firstTargets].sort()).toEqual([0, 1, 2]);
}, 30_000);

test("a last survivor wins before the final floor release", () => {
  const w = start(2);
  reveal(w);
  const s = w.symbol!;
  s.phase = "showdown";
  s.round = 5;
  s.until = 7;
  const [winner, rival] = w.players;
  rival.x = -0.5;
  advance(w, 55);
  expect(w.done).toBe(true);
  expect(symbolResults(w).map((p) => [p.id, p.place])).toEqual([
    [winner.id, 1],
    [rival.id, 2],
  ]);
  expect(s.tiles.some(supported)).toBe(true);
});

test("the two final tile centers hold two finalists until the fifth collapse", () => {
  const w = start(2);
  const s = w.symbol!;
  s.phase = "showdown";
  s.round = 5;
  s.until = 7;
  const pads = [s.tiles[19], s.tiles[20]];
  for (const tile of s.tiles) if (!pads.includes(tile)) tile.state = "missing";
  w.players.forEach((p, i) => Object.assign(p, center(pads[i])));
  advance(w, 418);
  expect(w.players.every((p) => p.alive)).toBe(true);
  expect(s.scale * Math.SQRT2).toBeLessThan(fighterDiameter);
  advance(w, 80);
  expect(w.done).toBe(true);
  expect(w.players[0].outAt).toBe(w.players[1].outAt);
  expect(symbolResults(w).map((p) => p.place)).toEqual([1, 1]);
});

test("wrong tiles lose support on the same tick while two players share a safe tile", () => {
  const w = start(3);
  reveal(w);
  const s = w.symbol!,
    safe = s.tiles.find((t) => t.symbol === s.target)!;
  const wrong = s.tiles.find((t) => t.symbol !== s.target)!;
  Object.assign(w.players[0], { x: safe.x + 0.38, y: safe.y + 0.5 });
  Object.assign(w.players[1], { x: safe.x + 0.63, y: safe.y + 0.5 });
  Object.assign(w.players[2], center(wrong));
  w.t = s.until - 0.02;
  advance(w);
  expect(w.players.every((p) => p.alive)).toBe(true);
  advance(w);
  expect(w.players.map((p) => p.alive)).toEqual([true, true, false]);
  expect(
    s.tiles
      .filter((t) => t.symbol !== s.target)
      .every((t) => t.state === "falling" && t.at === w.t),
  ).toBe(true);
  expect(tileAt(s, safe.x + 1, safe.y + 0.5)?.x).toBe(
    safe.x + 1 < s.cols ? safe.x + 1 : undefined,
  );
});

test("Dash crosses a one-tile gap and falls if there is no landing", () => {
  for (const landing of [true, false]) {
    const w = start(4);
    reveal(w);
    const s = w.symbol!,
      [p, ...others] = w.players;
    others.forEach((rival, i) => Object.assign(rival, { x: 0.5 + i, y: 2.5 }));
    Object.assign(p, { x: 1.5, y: 1.5, fx: 1, fy: 0 });
    tileAt(s, 2.5, 1.5)!.state = "missing";
    if (!landing) tileAt(s, 3.5, 1.5)!.state = "missing";
    advance(w, 1, new Map([[p.id, { ...neutral(), kitchenDash: true }]]));
    advance(w, 17);
    expect(p.x).toBeCloseTo(3.5);
    expect(p.alive).toBe(landing);
    expect(p.cool).toBeGreaterThan(2);
  }
});

test("Push sends a rival over the edge and credits the knockout", () => {
  const w = start(2);
  reveal(w);
  const [p, q] = w.players;
  Object.assign(p, { x: 0.8, y: 2.5, fx: -1, fy: 0 });
  Object.assign(q, { x: 0.24, y: 2.5 });
  advance(w, 1, new Map([[p.id, { ...neutral(), kitchenThrow: true }]]));
  advance(w, 15);
  expect(q.alive).toBe(false);
  expect(p.ko).toBe(1);
  advance(w, 52);
  expect(w.done).toBe(true);
  expect(symbolResults(w).map((p) => p.place)).toEqual([1, 2]);
});

test("a simultaneous fall ties, and disconnected players cannot rejoin the round after elimination", () => {
  const w = start(2);
  reveal(w);
  w.players.forEach((p) => {
    p.x = -0.5;
  });
  advance(w, 55);
  expect(symbolResults(w).map((p) => p.place)).toEqual([1, 1]);

  const connection = start(2);
  reveal(connection);
  const s = connection.symbol!;
  s.until = 19;
  connection.players[0].online = false;
  advance(connection, 490);
  expect(connection.players[0].alive).toBe(false);
  connection.players[0].online = true;
  advance(connection, 60);
  expect(connection.players[0].alive).toBe(false);
});

test("an authoritative 12-bot simulation reaches a result with complete rankings", () => {
  const w = start(12, 819);
  for (let i = 0; i < 9000 && !w.done; i++)
    advance(w, 1, new Map(w.players.map((p) => [p.id, symbolBot(w, p)])));
  expect(w.done).toBe(true);
  expect(symbolResults(w)).toHaveLength(12);
  expect(w.t).toBeLessThan(140);
});

test("three solid players fit on a tile and walking or dashing cannot cross a rival", () => {
  const crowded = start(3);
  reveal(crowded);
  const seat = [
    { x: 1.26, y: 1.27 },
    { x: 1.74, y: 1.27 },
    { x: 1.5, y: 1.72 },
  ];
  crowded.players.forEach((p, i) => Object.assign(p, seat[i]));
  advance(crowded, 6);
  expect(
    crowded.players.every(
      (p) => p.alive && Math.floor(p.x) === 1 && Math.floor(p.y) === 1,
    ),
  ).toBe(true);
  for (const airborne of [false, true]) {
    const w = start(3);
    reveal(w);
    const [a, b, c] = w.players;
    Object.assign(a, { x: 0.52, y: 1.5, fx: 1, fy: 0 });
    Object.assign(b, { x: 1.19, y: 1.5, fx: -1, fy: 0 });
    Object.assign(c, { x: 2.5, y: 2.5 });
    advance(
      w,
      1,
      new Map([[a.id, { ...neutral(), x: 1, kitchenDash: airborne }]]),
    );
    for (let i = 0; i < 18; i++) {
      advance(
        w,
        1,
        new Map([
          [a.id, { ...neutral(), x: 1 }],
          [b.id, { ...neutral(), x: -0.55 }],
        ]),
      );
      expect(b.x - a.x).toBeGreaterThanOrEqual(fighterDiameter - 0.001);
    }
    expect(a.alive && b.alive).toBe(true);
    expect(a.dash).toBe(0);
    expect(a.hit > 0).toBe(airborne);
  }
});
