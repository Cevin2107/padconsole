import { describe, it, expect, vi } from "vitest";
import { createArena } from "../apps/server/arena";
import type { World } from "../packages/shared/model";
import { games } from "../packages/shared/registry";
import { maps, award, dist, neutral } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";
import { islandRadius, shrinkingWarning } from "../games/sumo-battle";
import { eruption, sumoRules } from "../games/sumo-battle/config";
import { contacts } from "../games/sumo-battle/physics";
import { createInputBuffer } from "../packages/shared/input-buffer";

describe("controller input on a slow link", () => {
  it("sends only the newest joystick sample when the connection drains", () => {
    let writable = false;
    const sent: number[] = [];
    const buffer = createInputBuffer(input => sent.push(input.x), () => writable);
    buffer.push({ ...neutral(), x: .25 }, false, 0);
    buffer.push({ ...neutral(), x: .75 }, false, 50);
    expect(sent).toEqual([]);
    writable = true;
    expect(buffer.flush(90)).toBe(false);
    expect(sent).toEqual([.75]);
  });

  it("keeps a quick rescue press and release ordered through brief congestion", () => {
    let writable = false;
    const sent: boolean[] = [];
    const buffer = createInputBuffer(input => sent.push(!!input.brake), () => writable);
    buffer.push({ ...neutral(), brake: true }, true, 0);
    buffer.push(neutral(), true, 35);
    writable = true;
    expect(buffer.flush(70)).toBe(true);
    expect(buffer.flush(95)).toBe(false);
    expect(sent).toEqual([true, false]);
  });

  it("drops expired presses and clears unsent gestures on session reset", () => {
    let writable = false;
    const sent: boolean[] = [];
    const buffer = createInputBuffer(input => sent.push(input.action), () => writable);
    buffer.push({ ...neutral(), action: true }, true, 0);
    writable = true;
    expect(buffer.flush(200)).toBe(false);
    writable = false;
    buffer.push({ ...neutral(), action: true }, true, 210);
    buffer.clear();
    writable = true;
    expect(buffer.flush(230)).toBe(false);
    expect(sent).toEqual([]);
  });

  it("sends the first motion immediately after a recent idle sample", () => {
    const sent: number[] = [];
    const buffer = createInputBuffer(input => sent.push(input.x), () => true);
    buffer.push(neutral(), false, 0);
    buffer.push({ ...neutral(), x: .25 }, false, 10);
    buffer.push({ ...neutral(), x: .5 }, false, 35);
    buffer.push({ ...neutral(), x: .75 }, false, 50);
    expect(sent).toEqual([0, .25, .75]);
  });
});

it("catches up simulation ticks without sending a burst of old world frames", () => {
  let now = 0;
  const clock = vi.spyOn(performance, "now").mockImplementation(() => now);
  try {
    const frames: number[] = [];
    const handlers = new Map<string, (...args: unknown[]) => void>();
    const emit = (event: string, payload: unknown) => {
      if (event === "world") frames.push((payload as World).t);
    };
    const arena = createArena({
      to: () => ({ emit, volatile: { emit } }),
      on: (_, connect) => connect({
        id: "host",
        on: (event, handler) => handlers.set(event, handler),
        emit,
        join: () => {},
        leave: () => {},
      }),
    }, code => "/join?code=" + code);
    const command = handlers.get("command")!;
    handlers.get("hello")!({ role: "host" });
    command("select");
    command("addBot");
    command("addBot");
    command("configure", { queue: ["bomb-tag"], rounds: 1 });
    command("start");
    for (let i = 0; i < 200; i++) {
      now += 1000 / 60;
      arena.advance();
    }
    const previous = frames.at(-1)!;
    expect(previous).toBeGreaterThan(0);
    frames.length = 0;
    now += 150;
    arena.advance();
    expect(frames).toHaveLength(1);
    expect(frames[0] - previous).toBeGreaterThanOrEqual(.13);
  } finally {
    clock.mockRestore();
  }
});

const seats = (n: number) =>
  Array.from({ length: n }, (_, id) => ({
    id,
    name: "P" + id,
    ready: true,
    online: true,
  }));
const make = (n = 2) => newWorld(seats(n), maps[0], 714, games.sumo);
describe("sumo", () => {
  it("marks a seeded vent before giving only nearby players one knockback", () => {
    const w = newWorld(seats(2), maps[2], 714, games.sumo);
    const { x, y, at } = w.hazard;
    expect(w.hazard).toEqual(
      newWorld(seats(2), maps[2], 714, games.sumo).hazard,
    );
    const [near, far] = w.players;
    Object.assign(near, { x: x + 20, y });
    Object.assign(far, { x: x > 0 ? -280 : 280, y: 0 });
    w.t = at - 0.01;
    games.sumo.update(w, 1 / 60);
    expect(near.vx).toBe(0);
    tick(w, games.sumo, new Map());
    expect(near.vx).toBeGreaterThan(250);
    expect(far.vx).toBe(0);
    const speed = near.vx;
    tick(w, games.sumo, new Map());
    expect(near.vx).toBeLessThan(speed);
    w.t = at + eruption.active;
    games.sumo.update(w, 1 / 60);
    expect(w.hazard.at).toBe(at + eruption.interval);
  });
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
  it("shrinks in two phases, removes advanced items and scores survivors at 90s", () => {
    const w = make();
    w.t = 19;
    games.sumo.update(w, 0);
    expect(w.r).toBe(400);
    expect(w.items).toEqual([]);
    expect(shrinkingWarning(27)).toBe(true);
    expect(islandRadius(30)).toBe(400);
    expect(islandRadius(60)).toBe(310);
    for (const p of w.players) {
      p.x *= 0.3;
      p.y *= 0.3;
    }
    w.t = 89.99;
    tick(w, games.sumo, new Map());
    expect(w.r).toBe(110);
    expect(w.done).toBe(true);
    expect(w.players.map((p) => p.score)).toEqual([1, 1]);
    tick(w, games.sumo, new Map());
    expect(w.t).toBe(90);
  });
  it("head-on dashes rebound symmetrically and ice retains velocity", () => {
    function impact(dash: number, swap: boolean) {
      const w = make(),
        [a, b] = w.players;
      Object.assign(a, { x: -25, y: 0, vx: 410, vy: 0, dash });
      Object.assign(b, { x: 25, y: 0, vx: -410, vy: 0, dash });
      contacts(swap ? [b, a] : [a, b], 1);
      expect(Math.hypot(a.vx, a.vy)).toBeLessThanOrEqual(sumoRules.maxSpeed);
      expect(a.vx).toBeCloseTo(-b.vx);
      return b.vx;
    }
    expect(impact(0.1, false)).toBeGreaterThan(impact(0, false));
    expect(impact(0.1, false)).toBeCloseTo(impact(0.1, true));
    const ice = make(),
      land = make();
    ice.map = maps[1];
    for (const v of [ice, land]) {
      v.players[0].vx = 300;
      tick(v, games.sumo, new Map([[0, neutral()]]));
    }
    expect(ice.players[0].vx).toBeGreaterThan(land.players[0].vx);
  });
  it("normalizes eight directions and decelerates after releasing input", () => {
    for (let i = 0; i < 8; i++) {
      const w = make(),
        p = w.players[0],
        a = (i * Math.PI) / 4;
      p.x = p.y = 0;
      const input = new Map([
        [0, { x: Math.cos(a), y: Math.sin(a), action: false }],
      ]);
      for (let t = 0; t < 15; t++) tick(w, games.sumo, input);
      expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(230);
      tick(w, games.sumo, new Map());
      expect(Math.hypot(p.vx, p.vy)).toBeGreaterThan(0);
      for (let t = 0; t < 24; t++) tick(w, games.sumo, new Map());
      expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(0);
    }
  });
  it("uses the whole body for the edge and cancels dash on disconnect", () => {
    const w = make(),
      p = w.players[0];
    Object.assign(p, { x: 426, y: 0, fx: 1, fy: 0 });
    tick(w, games.sumo, new Map());
    expect(p.alive).toBe(true);
    tick(w, games.sumo, new Map([[0, { x: 1, y: 0, action: true }]]));
    expect(p.alive).toBe(false);
    expect(w.players.map((p) => p.score)).toEqual([0, 1]);
    const next = make(),
      a = next.players[0];
    tick(next, games.sumo, new Map([[0, { x: -1, y: 0, action: true }]]));
    const x = a.x;
    a.online = false;
    tick(next, games.sumo, new Map());
    expect([a.x, a.vx, a.dash]).toEqual([x, 0, 0]);
  });
  it("completes 20 simulated rounds with bots and 50/100 ms input queues", () => {
    for (let trial = 0; trial < 20; trial++) {
      const n = 2 + 2 * (trial % 5),
        delay = trial % 2 ? 6 : 3,
        w = make(n);
      const queue = new Map<
        number,
        Map<number, { x: number; y: number; action: boolean }>
      >();
      for (let i = 0; i < 5500 && !w.done; i++) {
        const moves = new Map(
          w.players.map((p, j) => {
            const angle = Math.atan2(-p.y, -p.x) + Math.sin(i / 47 + j) * 1.25;
            return [
              p.id,
              {
                x: Math.cos(angle),
                y: Math.sin(angle),
                action: i % 181 === j * 5,
              },
            ] as const;
          }),
        );
        queue.set(i + delay, moves);
        tick(w, games.sumo, queue.get(i) ?? new Map());
        queue.delete(i);
      }
      expect(w.done).toBe(true);
      expect(
        w.players.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)),
      ).toBe(true);
      expect(w.players.every((p) => p.score === Number(p.alive))).toBe(true);
    }
  });
});
it("awards mean rank for ties", () => {
  expect(award([3, 3, 1, 0])).toEqual([85, 85, 40, 10]);
  expect(award([0, 0])).toEqual([55, 55]);
});
it.each([2, 10])("supports %i players in every module", (n) => {
  for (const g of Object.values(games)) {
    const w = newWorld(seats(n), maps[2], 1, g);
    for (let i = 0; i < Math.max(5500, (g.seconds + 1) * 60) && !w.done; i++)
      tick(w, g, new Map());
    expect(w.done).toBe(true);
    expect(w.players.every((p) => Number.isFinite(g.rank(p, w)))).toBe(true);
  }
});
