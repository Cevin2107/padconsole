import { expect, test } from "vitest";
import { newWorld, tick } from "../packages/shared/physics";
import { zombie, zombieAdvance, zombieChoice } from "../games/zombie-survival";
import { obstacles, type Enemy } from "../games/zombie-survival";
import { rules, waves } from "../games/zombie-survival/config";
import { neutral } from "../packages/shared/model";

const setup = (players = 2) =>
  newWorld(
    Array.from({ length: players }, (_, id) => ({
      id,
      name: "P" + id,
      ready: true,
      online: true,
    })),
    "Đảo nổi",
    72,
    zombie,
  );
function begin(w: ReturnType<typeof setup>) {
  zombieChoice(w, 0, 2);
  zombieAdvance(w);
  tick(w, zombie, new Map());
  zombieAdvance(w, 0);
  tick(w, zombie, new Map());
  zombieChoice(w, 0, 2);
  zombieAdvance(w);
  tick(w, zombie, new Map());
  tick(w, zombie, new Map(), 2.6);
  tick(w, zombie, new Map(), 3.1);
}
const enemy = (x: number, y: number, kind = 0, hp = 46): Enemy => ({
  id: 900,
  kind,
  x,
  y,
  hp,
  max: hp,
  attack: 0,
  hit: -1,
  angle: 0,
});

test.each([2, 4, 6, 8, 12])("setup and capacity for %i survivors", (n) => {
  const w = setup(n),
    z = w.zombie!;
  zombieChoice(w, 0, 800);
  expect(z.votes).toEqual({});
  begin(w);
  expect(z.party[0].weapon).toBe(2);
  expect(z.stage).toBe("battle");
  expect(z.until - w.t).toBeCloseTo(waves[0]);
  expect(Object.keys(z.party)).toHaveLength(n);
  for (let i = 0; i < 360; i++) tick(w, zombie, new Map());
  expect(z.enemies.length).toBeGreaterThan(0);
});
test("auto fire respects cover, dash stops at obstacles, and skill is server controlled", () => {
  const w = setup();
  begin(w);
  const z = w.zombie!,
    p = w.players[0],
    s = z.party[0];
  const wall = obstacles(z, w.t)[0];
  Object.assign(p, {
    x: wall.x - wall.r - rules.radius - 2,
    y: wall.y,
    fx: 1,
    fy: 0,
  });
  Object.assign(w.players[1], { x: 550, y: 300 });
  const e = enemy(wall.x + wall.r + 45, wall.y);
  z.enemies = [e];
  const input = new Map([[0, { ...neutral(), x: 1, action: true, gas: true }]]);
  for (let i = 0; i < 13; i++) tick(w, zombie, input);
  expect(p.x).toBeLessThan(wall.x - wall.r);
  expect(s.skill).toBe(0);
  expect(e.hp).toBe(e.max);
  Object.assign(p, { x: 0, y: 0, dash: 0 });
  Object.assign(w.players[1], { x: -500, y: 230 });
  Object.assign(e, { x: 95, y: 0 });
  tick(w, zombie, new Map());
  expect(e.hp).toBeLessThan(e.max);
  z.enemies = [enemy(110, 0, 2, 200)];
  tick(w, zombie, new Map([[0, { ...neutral(), gas: true }]]));
  expect(s.skill).toBeGreaterThan(w.t);
  expect(z.enemies[0].hp).toBeLessThan(200);
});
test("downed teammate can be rescued, interrupting resets progress", () => {
  const w = setup();
  begin(w);
  const z = w.zombie!,
    [helper, friend] = w.players;
  const s = z.party[friend.id];
  Object.assign(helper, { x: 0, y: 0 });
  Object.assign(friend, { x: 30, y: 0 });
  friend.alive = false;
  s.hp = 0;
  s.down = w.t + 20;
  const holding = new Map([[helper.id, { ...neutral(), brake: true }]]);
  for (let i = 0; i < 70; i++) tick(w, zombie, holding);
  expect(s.revive).toBeGreaterThan(1);
  helper.online = false;
  tick(w, zombie, holding);
  expect(s.revive).toBe(0);
  expect(s.rescuer).toBeUndefined();
  expect(friend.alive).toBe(false);
  helper.online = true;
  for (let i = 0; i < 220; i++) tick(w, zombie, holding);
  expect(friend.alive).toBe(true);
  expect(s.hp).toBe(35);
  expect(s.rescuer).toBeUndefined();
  expect(z.party[helper.id].saves).toBe(1);
});
test("all waves advance, upgrades are one-shot, boss death wins and timeout loses", () => {
  const w = setup();
  begin(w);
  const z = w.zombie!;
  for (let wave = 1; wave < 10; wave++) {
    const p = z.party[0];
    w.t = z.until;
    tick(w, zombie, new Map());
    expect(z.stage).toBe("upgrade");
    expect(p.cards).toHaveLength(3);
    zombieChoice(w, 0, p.cards[0]);
    zombieChoice(w, 0, p.cards[1]);
    expect(p.picks).toHaveLength(wave);
    w.t = z.until;
    tick(w, zombie, new Map());
    w.t = z.until;
    tick(w, zombie, new Map());
  }
  const boss = z.enemies.find((e) => e.kind === 8)!;
  expect(boss.max).toBeGreaterThan(1000);
  const loss = structuredClone(w);
  loss.t = loss.zombie!.until;
  tick(loss, zombie, new Map());
  expect(loss.zombie!.outcome).toBe("defeat");
  boss.hp = 0;
  tick(w, zombie, new Map());
  expect(z.outcome).toBe("victory");
  tick(w, zombie, new Map(), 3.1);
  expect(w.done).toBe(true);
});
test("a wipe ends immediately and separate matches reset their state", () => {
  const w = setup();
  begin(w);
  for (const p of w.players) p.alive = false;
  tick(w, zombie, new Map());
  expect(w.zombie!.outcome).toBe("defeat");
  expect(setup().zombie!.stage).toBe("map");
});
test("eight players and 150 enemies remain finite and bounded across stress ticks", () => {
  const w = setup(8);
  begin(w);
  const z = w.zombie!;
  z.enemies = Array.from({ length: 150 }, (_, id) => ({
    ...enemy(
      ((id % 15) - 7) * 85,
      (Math.floor(id / 15) - 4.5) * 72,
      id % 8,
      900,
    ),
    id,
  }));
  for (const s of Object.values(z.party)) s.immune = 120;
  for (let i = 0; i < 600; i++) tick(w, zombie, new Map());
  expect(z.enemies.length).toBeGreaterThan(100);
  expect(z.enemies.length).toBeLessThanOrEqual(rules.maxEnemies);
  expect(
    z.enemies.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y)),
  ).toBe(true);
});
test("normal starts with mixed pressure and a telegraphed special raid", () => {
  const w = setup();
  zombieChoice(w, 0, 2);
  zombieAdvance(w);
  tick(w, zombie, new Map());
  zombieAdvance(w, 1);
  tick(w, zombie, new Map());
  zombieAdvance(w);
  tick(w, zombie, new Map());
  tick(w, zombie, new Map(), 2.6);
  tick(w, zombie, new Map(), 3.1);
  const z = w.zombie!;
  expect(z.enemies.length).toBeGreaterThanOrEqual(4);
  expect(z.enemies.map((e) => e.kind)).toContain(3);
  expect(
    Math.min(
      ...z.enemies.flatMap((e) =>
        w.players.map((p) => Math.hypot(p.x - e.x, p.y - e.y)),
      ),
    ),
  ).toBeGreaterThan(210);
  for (const player of Object.values(z.party)) player.immune = 100;
  for (let i = 0; i < 600; i++) tick(w, zombie, new Map());
  expect(z.raid).toBeGreaterThan(0);
  expect(z.enemies.some((e) => [1, 3, 6].includes(e.kind))).toBe(true);
});
