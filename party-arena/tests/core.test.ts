import { describe, it, expect } from "vitest";
import { games } from "../packages/shared/registry";
import { maps, award, dist, neutral } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";
const seats = (n: number) =>
  Array.from({ length: n }, (_, id) => ({
    id,
    name: "P" + id,
    ready: true,
    online: true,
  }));
const make = (n = 2) => newWorld(seats(n), maps[0], 714, games.sumo);
describe("sumo", () => {
  it("separates ten bodies pressed towards the centre", () => {
    const w = make(10);
    let deepest = 0;
    for (let i = 0; i < 1200; i++) {
      const inputs = new Map(
        w.players.map((p) => {
          const n = Math.hypot(p.x, p.y) || 1;
          return [p.id, { x: -p.x / n, y: -p.y / n, action: i % 151 === 0 }];
        }),
      );
      tick(w, games.sumo, inputs);
      for (const a of w.players)
        for (const b of w.players)
          if (a !== b && a.alive && b.alive)
            deepest = Math.max(deepest, 56 - dist(a, b));
    }
    expect(deepest).toBeLessThan(4);
  });
  it("enforces dash cooldown under repeated presses", () => {
    const w = make();
    const input = new Map([[0, { x: 0, y: 1, action: true }]]);
    tick(w, games.sumo, input);
    for (let i = 0; i < 35; i++) tick(w, games.sumo, input);
    expect(w.players[0].dash).toBe(0);
    expect(w.players[0].cool).toBeGreaterThan(1.8);
  });
  it("eliminates simultaneous falls together and credits recent contact", () => {
    const w = make();
    w.players[0].x = 450;
    w.players[1].x = -450;
    w.players[0].hitter = 1;
    w.players[0].lastHit = 0;
    tick(w, games.sumo, new Map());
    expect(w.players.map((p) => p.alive)).toEqual([false, false]);
    expect(w.players[1].ko).toBe(1);
    expect(w.players[0].outAt).toBe(w.players[1].outAt);
  });
  it("shrinks after warning, supplies timed boosts and expires at 90s", () => {
    const w = make();
    w.t = 19;
    games.sumo.update(w, 0);
    expect(w.r).toBe(410);
    expect(w.items.length).toBe(1);
    const p = w.players[0];
    w.items = [{ x: p.x, y: p.y, kind: "speed" }];
    tick(w, games.sumo, new Map());
    expect(p.boost).toBe(4);
    w.t = 89.99;
    tick(w, games.sumo, new Map());
    expect(w.r).toBe(110);
    expect(w.done).toBe(true);
  });
  it("shield absorbs strong collision and ice retains velocity", () => {
    const w = make();
    Object.assign(w.players[0], {
      x: 0,
      y: 0,
      vx: 650,
      fx: 1,
      fy: 0,
      dash: 0.18,
    });
    Object.assign(w.players[1], { x: 55, y: 0, shield: true });
    tick(w, games.sumo, new Map());
    expect(w.players[1].shield).toBe(false);
    const ice = make(),
      land = make();
    ice.map = maps[1];
    for (const v of [ice, land]) {
      v.players[0].vx = 300;
      tick(v, games.sumo, new Map([[0, neutral()]]));
    }
    expect(ice.players[0].vx).toBeGreaterThan(land.players[0].vx);
  });
});
it("awards mean rank for ties", () => {
  expect(award([3, 3, 1, 0])).toEqual([85, 85, 40, 10]);
  expect(award([0, 0])).toEqual([55, 55]);
});
it.each([2, 10])("supports %i players in every module", (n) => {
  for (const g of Object.values(games)) {
    const w = newWorld(seats(n), maps[2], 1, g);
    for (let i = 0; i < 5500 && !w.done; i++) tick(w, g, new Map());
    expect(w.done).toBe(true);
    expect(w.players.every((p) => Number.isFinite(g.rank(p, w)))).toBe(true);
  }
});
