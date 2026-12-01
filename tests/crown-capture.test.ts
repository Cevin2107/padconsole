import { expect, test } from "vitest";
import {
  captureBot,
  captureResults,
  crownCapture,
  setupCapture,
} from "../games/crown-capture";
import { crownMaps, crownWalls } from "../games/crown-capture/maps";
import { newWorld, tick } from "../packages/shared/physics";
import { type Input } from "../packages/shared/model";

const start = (count = 2) =>
  newWorld(
    Array.from({ length: count }, (_, id) => ({
      id,
      name: "P" + id,
      ready: true,
      online: true,
    })),
    "Đảo nổi",
    22,
    crownCapture,
  );
const step = (
  w: ReturnType<typeof start>,
  count: number,
  input = new Map<number, Input>(),
) => {
  for (let i = 0; i < count; i++) tick(w, crownCapture, input);
};
const at = (x: number, y = 0) => ({ x, y });

test("resolves simultaneous pickup, protects the holder and drops the crown on disconnect", () => {
  const w = start(),
    [a, b] = w.players;
  Object.assign(a, at(-21));
  Object.assign(b, at(21));
  step(w, 1);
  expect(w.holder).toBe(a.id);
  step(
    w,
    1,
    new Map([[b.id, { x: -1, y: 0, action: false, kitchenThrow: true }]]),
  );
  expect(w.holder).toBe(a.id);
  a.online = false;
  step(w, 1);
  expect(w.holder).toBe(-1);
  Object.assign(b, w.capture!.crown);
  step(w, 1);
  expect(w.holder).toBe(b.id);
});
test("charged punch reaches farther, blocks immediate repick and grants stun immunity", () => {
  const w = start(3),
    [a, b, c] = w.players;
  Object.assign(a, at(0));
  Object.assign(b, at(-108));
  Object.assign(c, at(330));
  step(w, 65);
  const charging = new Map([
    [b.id, { x: 0.001, y: 0, action: false, drift: true, kitchenThrow: true }],
  ]);
  b.fx = 1;
  b.fy = 0;
  step(w, 45, charging);
  step(w, 1);
  expect(w.holder).toBe(-1);
  expect(w.capture!.event?.kind).toBe("drop");
  expect(w.capture!.fighters[b.id].punch - w.t).toBeCloseTo(2.65);
  expect(w.capture!.fighters[a.id].guard).toBeGreaterThan(
    w.capture!.fighters[a.id].stun,
  );
  step(w, 18);
  Object.assign(a, {
    ...at(w.capture!.crown.x, w.capture!.crown.y),
    vx: 0,
    vy: 0,
  });
  step(w, 1);
  expect(w.holder).toBe(-1);
});
test("frenzy doubles hold points, preserves streak bonuses and ends the round", () => {
  const w = start(),
    [a] = w.players;
  w.t = 98.5;
  Object.assign(a, at(0));
  step(w, 1);
  step(w, 600);
  expect(a.score).toBe(21);
  step(w, 690);
  expect(w.done).toBe(true);
  expect(captureResults(w)[0]).toMatchObject({ id: a.id, place: 1, score: 48 });
});
test("dash stays within arena geometry and starts its cooldown", () => {
  const w = start(),
    [a] = w.players;
  const wall = crownWalls(w.capture!, 0)[0];
  Object.assign(a, at(wall.x - wall.w / 2 - 35, wall.y));
  step(
    w,
    1,
    new Map([[a.id, { x: 1, y: 0, action: false, kitchenDash: true }]]),
  );
  step(w, 18);
  expect(a.x).toBeLessThanOrEqual(wall.x - wall.w / 2 - 21);
  expect(a.cool).toBeGreaterThan(2.6);
});
test(
  "all eight maps run a 12-player simulation with a single valid crown",
  { timeout: 30_000 },
  () => {
    for (const map of crownMaps) {
      const w = start(12);
      setupCapture(w, map.id);
      expect(
        w.players.every(
          (p) =>
            Math.abs(
              Math.hypot(p.x, p.y) - Math.hypot(w.players[0].x, w.players[0].y),
            ) < 1e-7,
        ),
      ).toBe(true);
      for (let i = 0; i < 1800; i++) {
        const inputs = new Map(w.players.map((p) => [p.id, captureBot(w, p)]));
        tick(w, crownCapture, inputs);
      }
      expect(
        w.players.every(
          (p) =>
            Number.isFinite(p.x + p.y) &&
            Math.abs(p.x) < w.capture!.width &&
            Math.abs(p.y) < w.capture!.depth,
        ),
      ).toBe(true);
      expect(w.players.some((p) => p.score > 0)).toBe(true);
      expect(w.holder === -1 || w.players.some((p) => p.id === w.holder)).toBe(
        true,
      );
      expect(Object.keys(w.capture!.fighters)).toHaveLength(12);
    }
  },
);
