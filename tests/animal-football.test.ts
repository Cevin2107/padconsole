import { expect, it } from "vitest";
import {
  animalFootball,
  balancedTeams,
  footballBot,
  setupFootball,
} from "../games/animal-football";
import { maps, neutral } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";
import {
  footballRules,
  type FootballMode,
} from "../games/animal-football/config";
function make(n = 8, mode: FootballMode = "classic") {
  const w = newWorld(
    Array.from({ length: n }, (_, id) => ({
      id,
      name: "P" + id,
      ready: true,
      online: true,
    })),
    maps[0],
    7,
    animalFootball,
  );
  setupFootball(w, {
    teams: balancedTeams(w.players.map((p) => p.id)),
    mode,
    replay: true,
  });
  return w;
}
it.each([2, 4, 6, 8, 12])(
  "places %i football players in two balanced teams",
  (n) => {
    const w = make(n),
      f = w.football!;
    expect(Object.values(f.players).filter((p) => p.team === 0)).toHaveLength(
      n / 2,
    );
    expect(
      w.players.every((p) => Math.abs(p.x) < f.x && Math.abs(p.y) < f.y),
    ).toBe(true);
    expect(new Set(w.players.map((p) => p.x + ":" + p.y)).size).toBe(n);
  },
);
it("charges and releases a shot, spends stamina and releases an offline owner", () => {
  const w = make(2),
    f = w.football!,
    p = w.players[0],
    b = f.balls[0];
  b.owner = p.id;
  for (let i = 0; i < 41; i++)
    tick(
      w,
      animalFootball,
      new Map([[p.id, { x: 0, y: 0, action: false, shoot: true }]]),
    );
  expect(f.players[p.id].charge).toBeCloseTo(41 / 60);
  tick(w, animalFootball, new Map([[p.id, neutral()]]));
  expect(f.event?.label).toBe("PERFECT SHOT!");
  expect(b.owner).toBe(-1);
  expect(b.vx).toBeGreaterThan(900);
  const stamina = f.players[p.id].stamina;
  tick(
    w,
    animalFootball,
    new Map([[p.id, { x: 1, y: 0, action: false, sprint: true }]]),
  );
  expect(f.players[p.id].stamina).toBeLessThan(stamina);
  b.owner = p.id;
  p.online = false;
  tick(w, animalFootball, new Map());
  expect(b.owner).toBe(-1);
});
it("deflects a post strike and counts a full crossing only once", () => {
  const w = make(),
    f = w.football!,
    b = f.balls[0];
  Object.assign(b, { x: f.x - 24, y: f.goal, vx: 1400 });
  tick(w, animalFootball, new Map());
  expect(b.vx).toBeLessThan(0);
  expect(f.score).toEqual([0, 0]);
  Object.assign(b, { x: f.x - 4, y: 0, vx: 1400 });
  for (let i = 0; i < 12; i++) tick(w, animalFootball, new Map());
  expect(f.score).toEqual([1, 0]);
  expect(f.celebration).toBeGreaterThan(w.t);
  const elapsed = f.elapsed;
  for (let i = 0; i < 60; i++) tick(w, animalFootball, new Map());
  expect(f.elapsed).toBe(elapsed);
  expect(f.score).toEqual([1, 0]);
});
it("starts Golden Goal when regulation ends tied and draws after 60 more seconds", () => {
  const w = make(),
    f = w.football!;
  f.elapsed = footballRules.duration - 0.01;
  tick(w, animalFootball, new Map());
  expect(f.overtime).toBe(true);
  f.elapsed = footballRules.duration + footballRules.overtime - 0.01;
  tick(w, animalFootball, new Map());
  expect(w.done).toBe(true);
  expect(f.score).toEqual([0, 0]);
});

it("uses the input edge to release a tap that was shorter than a simulation tick", () => {
  const w = make(2),
    f = w.football!,
    p = w.players[0],
    b = f.balls[0];
  b.owner = p.id;
  tick(w, animalFootball, new Map([[p.id, { ...neutral(), quickShot: true }]]));
  expect(b.owner).toBe(-1);
  expect(b.vx).toBeGreaterThan(450);
});

it("clears charge when touch is cancelled without shooting", () => {
  const w = make(2),
    f = w.football!,
    p = w.players[0],
    b = f.balls[0];
  b.owner = p.id;
  f.players[p.id].held = true;
  f.players[p.id].charge = 0.66;
  tick(
    w,
    animalFootball,
    new Map([[p.id, { ...neutral(), cancelShot: true }]]),
  );
  expect(f.players[p.id].charge).toBe(0);
  expect(b.owner).toBe(p.id);
  expect(f.players[p.id].shots).toBe(0);
});
it("plays a 4v4 Golden Goal with bot decisions, replay and a single winner", () => {
  const w = make(8, "golden"),
    f = w.football!;
  for (let i = 0; i < 3600 && !w.done; i++)
    tick(
      w,
      animalFootball,
      new Map(w.players.map((p) => [p.id, footballBot(w, p)])),
    );
  expect(w.done).toBe(true);
  expect(f.score.reduce((a, b) => a + b)).toBe(1);
  expect(f.replay?.length).toBeGreaterThan(0);
  expect(f.event?.label).toBe("GOLDEN GOAL!");
  expect(make(8, "golden").football?.score).toEqual([0, 0]);
});

it("finishes First to 5 on the fifth goal and preserves the final score through celebration", () => {
  const w = make(4, "five"),
    f = w.football!;
  f.score[0] = 4;
  Object.assign(f.balls[0], { x: f.x - 4, y: 0, vx: 1400 });
  for (let i = 0; i < 200 && !w.done; i++) tick(w, animalFootball, new Map());
  expect(w.done).toBe(true);
  expect(f.score).toEqual([5, 0]);
});

it("announces a Chaos event before it starts and keeps its effect out of Classic", () => {
  const w = make(6, "chaos"),
    f = w.football!;
  f.elapsed = 14;
  tick(w, animalFootball, new Map());
  expect(f.pending).toBeDefined();
  expect(f.chaos).toBeUndefined();
  const chosen = f.pending;
  f.elapsed = f.chaosUntil;
  tick(w, animalFootball, new Map());
  expect(f.chaos).toBe(chosen);
  expect(f.chaosUntil - f.elapsed).toBeGreaterThanOrEqual(8);
  const classic = make(6);
  classic.football!.elapsed = 40;
  tick(classic, animalFootball, new Map());
  expect(classic.football!.pending).toBeUndefined();
});
it("spawns waves of field skills, preserves inventory through kick-off and spends it once", () => {
  const w = make(2),
    f = w.football!,
    [p] = w.players;
  f.elapsed = 8;
  tick(w, animalFootball, new Map());
  expect(f.skillDrops).toHaveLength(2);
  const drop = f.skillDrops![0];
  Object.assign(p, { x: drop.x, y: drop.y });
  tick(w, animalFootball, new Map());
  const state = f.players[p.id];
  expect(state.skill).toBe("burst");
  f.celebration = w.t;
  tick(w, animalFootball, new Map());
  expect(state.skill).toBe("burst");
  tick(
    w,
    animalFootball,
    new Map([[p.id, { ...neutral(), footballSkill: true }]]),
  );
  expect(state.skill).toBeUndefined();
  expect(state.skillBoost).toBeGreaterThan(w.t);
});
it("allows a tackle near the dribbler and protects the new possession briefly", () => {
  const w = make(2),
    f = w.football!,
    [owner, tackler] = w.players,
    b = f.balls[0];
  Object.assign(owner, { x: 0, y: 0 });
  Object.assign(tackler, { x: -61, y: 0 });
  Object.assign(b, { owner: owner.id, x: 36, y: 0 });
  f.players[tackler.id].tackle = 0.2;
  tick(w, animalFootball, new Map());
  expect(b.owner).toBe(tackler.id);
  expect(f.players[tackler.id].steals).toBe(1);
  expect(b.lock).toBeGreaterThan(w.t);
});
