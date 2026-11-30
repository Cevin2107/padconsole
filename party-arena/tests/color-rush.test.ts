import { test, expect } from "vitest";
import { color, useSpawn } from "../games/color-rush";
import { capture, entries, tileAt } from "../games/color-rush/grid";
import { dimensions, rules } from "../games/color-rush/config";
import { newWorld, tick } from "../packages/shared/physics";
import { award } from "../packages/shared/model";
import { TileReplica } from "../games/color-rush/replica";
const create = (n = 2) =>
  newWorld(
    Array.from({ length: n }, (_, id) => ({
      id,
      name: "P" + id,
      ready: true,
      online: true,
    })),
    "Đảo nổi",
    21,
    color,
  );

test("ownership replica detects a lost delta and recovers from a keyframe", () => {
  const grid = create().territory!,
    replica = new TileReplica();
  expect(
    replica.apply({
      roundKey: 1,
      from: 0,
      revision: 0,
      full: true,
      tiles: grid.tiles.map((t) => ({ ...t })),
    }),
  ).toBe("applied");
  capture(grid, [{ tile: 1, id: 0, t: 0.3 }], 1);
  capture(grid, [{ tile: 2, id: 1, t: 0.3 }], 2);
  expect(
    replica.apply({
      roundKey: 1,
      from: 1,
      revision: 2,
      full: false,
      tiles: [grid.tiles[2]],
    }),
  ).toBe("gap");
  expect(replica.tiles[1].owner).toBe(-1);
  expect(
    replica.apply({
      roundKey: 1,
      from: 0,
      revision: 2,
      full: true,
      tiles: grid.tiles,
    }),
  ).toBe("applied");
  expect(replica.tiles.map((t) => t.owner)).toEqual(
    grid.tiles.map((t) => t.owner),
  );
  expect(
    replica.apply({
      roundKey: 1,
      from: 0,
      revision: 1,
      full: false,
      tiles: [grid.tiles[1]],
    }),
  ).toBe("ignored");
});

test("neutral and enemy capture transfer ownership exactly once", () => {
  const w = create(),
    g = w.territory!;
  capture(g, [{ id: 0, tile: 8, t: 0.4 }], 0.5);
  capture(g, [{ id: 0, tile: 8, t: 0.6 }], 0.6);
  expect(g.revision).toBe(1);
  capture(g, [{ id: 1, tile: 8, t: 0.4 }], 0.8);
  expect(g.tiles[8]).toMatchObject({ owner: 1, previousOwner: 0, revision: 2 });
  expect(g.stats[0]).toMatchObject({ owned: 0, lost: 1 });
  expect(g.stats[1]).toMatchObject({
    owned: 1,
    captured: 1,
    stolen: 1,
    peak: 1,
  });
  expect(entries(g, { x: 520, y: 32 }, { x: 530, y: 32 })).toEqual([]);
});
test("last arrival wins, equal arrival preserves neutral or existing owner regardless of array order", () => {
  for (const reverse of [false, true]) {
    const g = create(3).territory!;
    const candidates = [
      { id: 0, tile: 3, t: 0.6 },
      { id: 1, tile: 3, t: 0.6 },
    ];
    capture(g, reverse ? candidates.slice().reverse() : candidates, 0.8);
    expect(g.tiles[3].owner).toBe(-1);
    capture(g, [...candidates, { id: 2, tile: 3, t: 0.7 }], 0.9);
    expect(g.tiles[3].owner).toBe(2);
    capture(g, candidates, 1);
    expect(g.tiles[3].owner).toBe(2);
  }
});
test("swept traversal skips corner-only neighbors and visits all dash tiles", () => {
  const g = create().territory!;
  expect(
    entries(g, { x: 32, y: 32 }, { x: 224, y: 224 }).map((x) => x.tile),
  ).toEqual([13, 26, 39]);
  expect(
    entries(g, { x: 32, y: 32 }, { x: 257, y: 32 }).map((x) => x.tile),
  ).toEqual([1, 2, 3, 4]);
  expect(entries(g, { x: 32, y: 96 }, { x: 64, y: 64 })).toEqual([]);
  expect(
    entries(g, { x: 150, y: 64 }, { x: 20, y: 64 }).map((x) => x.tile),
  ).toEqual([13, 12]);
});
test("normalized movement, cooldown, boundary, and disconnect", () => {
  const w = create(),
    p = w.players[0];
  for (let i = 0; i < 15; i++)
    tick(w, color, new Map([[0, { x: 1, y: 1, action: false }]]));
  expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(rules.speed);
  p.x = rules.radius + 1;
  p.y = 90;
  tick(w, color, new Map([[0, { x: -1, y: 0, action: true }]]));
  expect(p.x).toBe(rules.radius);
  expect(p.cool).toBe(rules.dashCooldown);
  p.online = false;
  const [x, y] = [p.x, p.y];
  for (let i = 0; i < 60; i++)
    tick(w, color, new Map([[0, { x: 1, y: 1, action: true }]]));
  expect([p.x, p.y, p.dash]).toEqual([x, y, 0]);
  expect(w.territory!.stats[0].dashes).toBe(1);
  p.online = true;
  tick(w, color, new Map([[0, { x: 1, y: 0, action: true }]]));
  expect(w.territory!.stats[0].dashes).toBe(1);
});
test("rotating resets, neutral during countdown, tie and immutable end", () => {
  const w = create(),
    g = w.territory!;
  expect(g.tiles.every((t) => t.owner === -1)).toBe(true);
  const initial = tileAt(g, w.players[0]);
  useSpawn(w, 2);
  expect(tileAt(g, w.players[0])).not.toBe(initial);
  w.limit = 1 / 60;
  tick(w, color, new Map());
  expect(w.done).toBe(true);
  expect(award(w.players.map((p) => p.score))).toEqual([55, 55]);
  const revision = g.revision;
  tick(w, color, new Map([[0, { x: 1, y: 1, action: true }]]));
  expect(g.revision).toBe(revision);
});
test.each([2, 5, 10])(
  "randomized territory conservation with %s players",
  (n) => {
    const w = create(n),
      g = w.territory!;
    expect([g.cols, g.rows]).toEqual(dimensions(n));
    let rng = 13;
    const rand = () =>
      (rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    for (let i = 0; i < 3600; i++) {
      const inputs = new Map(
        w.players.map((p) => {
          const a = rand() * Math.PI * 2;
          return [
            p.id,
            { x: Math.cos(a), y: Math.sin(a), action: rand() < 0.1 },
          ] as const;
        }),
      );
      tick(w, color, inputs);
      if (i % 60 === 0) {
        for (const p of w.players)
          expect(
            g.tiles.filter((t) => t.owner === p.id).length * rules.tilePoints,
          ).toBe(p.score);
        expect(w.players.reduce((s, p) => s + p.score, 0)).toBeLessThanOrEqual(
          g.tiles.length * rules.tilePoints,
        );
      }
    }
    expect(g.revision).toBeGreaterThan(n * 8);
  },
);
