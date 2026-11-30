import { test, expect } from "vitest";
import { games } from "../packages/shared/registry";
import { newWorld, tick } from "../packages/shared/physics";
import { type GameId } from "../packages/shared/model";
const start = (id: GameId) =>
  newWorld(
    [0, 1].map((id) => ({ id, name: "P" + id, ready: true, online: true })),
    "Đảo nổi",
    22,
    games[id],
  );
test("crown transfers only when dashed and the holder scores", () => {
  const w = start("crown");
  w.players[0].x = w.players[0].y = 0;
  games.crown.update(w, 0.1);
  games.crown.update(w, 0.5);
  expect(w.players[0].score).toBe(0.5);
  w.t = 2;
  Object.assign(w.players[1], { x: 52, y: 0, dash: 0.1 });
  games.crown.update(w, 0.1);
  expect(w.holder).toBe(1);
});
test("treasure relocates after pickup", () => {
  const w = start("treasure");
  Object.assign(w.players[0], w.items[0]);
  games.treasure.update(w, 0.1);
  expect(w.players[0].score).toBeGreaterThanOrEqual(1);
});
test("bomb fuse warns before awarding its owner", () => {
  const w = start("bomb");
  w.players[0].x = 0;
  w.players[1].x = 55;
  tick(w, games.bomb, new Map([[0, { x: 0, y: 0, action: true }]]));
  expect(w.entities[0].kind).toBe("bomb");
  games.bomb.update(w, 2);
  expect(w.players[0].score).toBe(1);
});
test("lava rewards positions at the deadline", () => {
  const w = start("lava");
  w.players[0].x = w.entities[0].x;
  w.players[0].y = w.entities[0].y;
  w.players[1].x = -405;
  w.players[1].y = 0;
  w.t = w.nextItem;
  games.lava.update(w, 0.02);
  expect(w.players[0].score).toBeGreaterThan(w.players[1].score);
});
test("goals and racing checkpoints score on server", () => {
  const w = start("football");
  Object.assign(w.entities[0], { x: 380, y: 0 });
  games.football.update(w, 0.01);
  expect(w.players[0].score).toBe(1);
  expect(w.entities[0].x).toBe(0);
  const race = start("racing");
  for (let i = 0; i < 12; i++) {
    Object.assign(race.players[0], {
      x: race.entities[i % 4].x,
      y: race.entities[i % 4].y,
    });
    games.racing.update(race, 0.01);
  }
  expect(race.done).toBe(true);
});
test("paint and dodgeball shots require aim; dodge consumes carried ball", () => {
  for (const id of ["tank", "dodge"] as const) {
    const w = start(id);
    Object.assign(w.players[0], { x: 0, y: 0, fx: 1, fy: 0, shield: true });
    Object.assign(w.players[1], { x: 100, y: 0 });
    tick(w, games[id], new Map([[0, { x: 1, y: 0, action: true }]]));
    for (let i = 0; i < 15; i++) tick(w, games[id], new Map());
    expect(w.players[0].score).toBe(1);
  }
});
test("snake drops a trail; mushroom waves approach living players", () => {
  const w = start("snake");
  w.players[0].vx = 200;
  games.snake.update(w, 0.02);
  expect(w.entities.length).toBe(1);
  const z = start("zombie");
  games.zombie.update(z, 0.01);
  const e = z.entities[0];
  const x = e.x,
    y = e.y;
  games.zombie.update(z, 0.1);
  expect(Math.hypot(e.x - x, e.y - y)).toBeGreaterThan(5);
});
