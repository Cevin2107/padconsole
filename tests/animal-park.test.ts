import { expect, it } from "vitest";
import { newWorld, tick } from "../packages/shared/physics";
import { maps, neutral } from "../packages/shared/model";
import { animalPark, setupPark, slabs } from "../games/animal-park";
import { parkBot } from "../games/animal-park/bot";
import { parkCameraTarget, parkLevel, parkWorlds } from "../games/animal-park/levels";

const field = (count: number, index = 0) => {
  const w = newWorld(Array.from({ length: count }, (_, id) => ({ id, name: "P" + id, ready: true, online: true })),
    maps[0], 1, animalPark);
  setupPark(w, index);
  return w;
};

it("keeps the rope enabled in every chapter and every supported team size", () => {
  for (const chapter of parkWorlds) for (const size of [2, 3, 4, 5, 6, 7, 8]) {
    chapter.levels.forEach((_, index) => {
      expect(parkLevel(index, size, chapter.id).rope).toBeGreaterThan(0);
    });
  }
});

it("a bot collects the first key and finishes the meadow stage with a player", () => {
  const w = field(2), s = w.park!, [player, bot] = w.players;
  bot.bot = true;
  for (let i = 0; i < 1000 && !s.transition; i++) {
    const jump = player.x > 575 && player.x < 782;
    tick(w, animalPark, new Map([
      [player.id, { ...neutral(), x: player.x < 1430 ? 1 : 0, action: jump, shoot: jump }],
      [bot.id, parkBot(w, bot)],
    ]));
  }
  expect(s.keys[0].owner).toBe(bot.id);
  expect(s.transition?.kind).toBe("clear");
});

it.each([2, 8])("clears the first meadow stage with %i players using physics inputs", count => {
  const w = field(count), initial = w.park!;
  for (let i = 0; i < 1200 && w.park === initial; i++) {
    const inputs = new Map(w.players.map(p => {
      const collecting = p.id === 0 && initial.keys[0].owner === undefined;
      const target = collecting ? 1002 : 1435;
      const jump = (p.x >= 572 && p.x < 781) || collecting && p.x >= 861;
      return [p.id, { ...neutral(), x: Math.abs(target - p.x) < 12 ? 0 : Math.sign(target - p.x), shoot: jump, action: jump }];
    }));
    tick(w, animalPark, inputs);
  }
  expect(w.park!.index).toBe(1);
  expect(w.park!.cleared).toBe(1);
  expect(w.park!.totalTries).toBe(2);
});

it("supports an eight-animal tower and carries the whole stack", () => {
  const w = field(8);
  for (const p of w.players) { p.x = 315; p.y = 705 - p.id * 44; }
  tick(w, animalPark, new Map());
  for (let i = 0; i < 70; i++) tick(w, animalPark, new Map([[0, { ...neutral(), x: 1 }]]));
  const base = w.players[0];
  expect(base.x).toBeGreaterThan(500);
  for (const p of w.players.slice(1)) {
    expect(p.x).toBeCloseTo(base.x);
    expect(p.y).toBeCloseTo(base.y - p.id * 44);
  }
});

it("resets the whole party after a fall and waits intact for a reconnect", () => {
  const w = field(4), p = w.players[0];
  p.online = false;
  p.y = 899;
  tick(w, animalPark, new Map());
  expect(w.park!.waiting).toBe(true);
  expect(w.park!.transition).toBeUndefined();
  p.online = true;
  for (let i = 0; i < 70; i++) tick(w, animalPark, new Map());
  expect(w.park!.tries).toBe(2);
  expect(p.y).toBe(705);
});

it("requires enough weight and only moves a heavy box when enough players push", () => {
  const w = field(8, 2), plate = w.park!.level.plate!;
  for (const p of w.players.slice(2)) p.x = plate.x - 50;
  for (const p of w.players.slice(0, 2)) p.x = plate.x + 30 + p.id * 45;
  tick(w, animalPark, new Map());
  expect(w.park!.gateOpen).toBe(false);
  w.players[2].x = plate.x + 121;
  tick(w, animalPark, new Map());
  expect(w.park!.gateOpen).toBe(true);
  setupPark(w, 3);
  const initial = w.park!.boxX!;
  const right = { ...neutral(), x: 1 };
  for (const p of w.players.slice(3)) p.x = initial - 130;
  for (const p of w.players.slice(0, 3)) p.x = initial - 58;
  tick(w, animalPark, new Map([[0, right], [1, right]]));
  expect(w.park!.boxX).toBe(initial);
  tick(w, animalPark, new Map([[0, right], [1, right], [2, right]]));
  expect(w.park!.boxX).toBeGreaterThan(initial);
});

it("moves an attached rider and constrains the rope", () => {
  const w = field(2, 4), [a, b] = w.players, s = w.park!;
  const platform = slabs(s, 0)[2];
  Object.assign(a, { x: platform.x + 52, y: platform.y });
  Object.assign(b, { x: platform.x + 68, y: platform.y });
  for (let i = 0; i < 42; i++) tick(w, animalPark, new Map());
  expect(a.x).toBeGreaterThan(platform.x + 70);
  b.x = a.x + 350;
  for (let i = 0; i < 4; i++) tick(w, animalPark, new Map());
  expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeLessThan(s.level.rope! + 3);
});

it("lets the rope go slack, then transfers a pull to a stationary partner in an ordinary level", () => {
  const w = field(2), [a, b] = w.players;
  const left = { ...neutral(), x: -1 };
  a.x = 395; b.x = 440;
  for (let i = 0; i < 12; i++) tick(w, animalPark, new Map([[a.id, left]]));
  expect(b.x).toBe(440);
  for (let i = 0; i < 90; i++) tick(w, animalPark, new Map([[a.id, left]]));
  expect(b.x).toBeLessThan(410);
  expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThanOrEqual(w.park!.level.rope! + .1);
  expect(a.y).toBe(705);
  expect(b.y).toBe(705);
});

it("does not let one team member pull another through a locked gate", () => {
  const w = field(2);
  setupPark(w, 0, undefined, false, "town");
  const gate = w.park!.level.gates![0];
  const [a, b] = w.players;
  a.x = gate.x - 20; b.x = gate.x + 380;
  for (let i = 0; i < 30; i++) tick(w, animalPark, new Map([[b.id, { ...neutral(), x: 1 }]]));
  expect(a.x).toBeLessThan(gate.x);
  expect(b.x).toBeGreaterThan(gate.x);
  expect(w.park!.signals.A).toBe(false);
});

it("keeps the bus docked until everyone boards, then records the crossing for every rider", () => {
  const w = field(2);
  setupPark(w, 2, undefined, false, "city");
  const s = w.park!, deck = s.level.platforms[2];
  const [a, b] = w.players;
  Object.assign(a, { x: 621, y: deck.y });
  Object.assign(b, { x: 500, y: 705 });
  for (let i = 0; i < 40; i++) tick(w, animalPark, new Map());
  expect(s.liftLoads[2]).toBe(1);
  expect(slabs(s, w.t)[2].x).toBe(deck.x);
  Object.assign(b, { x: 640, y: deck.y });
  for (let i = 0; i < 170; i++) tick(w, animalPark, new Map());
  expect(slabs(s, w.t)[2].x).toBeGreaterThan(deck.x + 230);
  expect(s.runners[a.id].rides & 4).toBe(4);
  expect(s.runners[b.id].rides & 4).toBe(4);
});

it("requires a teammate for the high key and all players for chapter completion", () => {
  const w = field(2, 1), [base, jumper] = w.players;
  const jump = { ...neutral(), action: true, shoot: true };
  const inputs = new Map([[jumper.id, jump]]);
  Object.assign(jumper, { x: 755, y: 587 });
  tick(w, animalPark, new Map());
  for (let i = 0; i < 48; i++) tick(w, animalPark, inputs);
  expect(w.park!.keys[0].owner).toBeUndefined();
  Object.assign(base, { x: 755, y: 587 });
  Object.assign(jumper, { x: 755, y: 543 });
  tick(w, animalPark, new Map());
  for (let i = 0; i < 48; i++) tick(w, animalPark, inputs);
  expect(w.park!.keys[0].owner).toBe(jumper.id);
  setupPark(w, 5);
  const s = w.park!;
  s.gateOpen = true;
  for (const key of s.keys) key.owner = jumper.id;
  base.x = s.level.exit[0] - 130;
  Object.assign(jumper, { x: s.level.exit[0], y: s.level.exit[1] });
  tick(w, animalPark, new Map());
  expect(s.transition).toBeUndefined();
  Object.assign(base, { x: s.level.exit[0], y: s.level.exit[1] });
  tick(w, animalPark, new Map());
  expect(s.transition?.kind).toBe("clear");
  for (let i = 0; i < 250; i++) tick(w, animalPark, new Map());
  expect(w.done).toBe(true);
  expect(s.cleared).toBe(1);
});


function driveTown(w: ReturnType<typeof field>, targets: number[], frames: number, jumpers: number[] = []) {
  for (let i = 0; i < frames; i++) tick(w, animalPark, new Map(w.players.map((p, j) => {
    const x = Math.abs(targets[j] - p.x) < 9 ? 0 : Math.sign(targets[j] - p.x);
    return [p.id, { ...neutral(), x, action: jumpers.includes(j), shoot: jumpers.includes(j) }];
  })));
}

it.each([2, 8])("solves the town hold-and-release gate with %i real simulation inputs", count => {
  const w = field(count);
  setupPark(w, 0, undefined, false, "town");
  const s = w.park!;
  driveTown(w, [707, ...Array(count - 1).fill(970)], 245);
  expect(s.signals.B).toBe(true);
  expect(w.players[0].x).toBeLessThan(755);
  driveTown(w, Array(count).fill(1057), 165);
  expect(s.signals.A).toBe(false);
  expect(w.players.every(p => p.x > 900)).toBe(true);
  driveTown(w, [1180, ...Array(count - 1).fill(1450)], 80, [0]);
  expect(s.door).toBe(true);
  driveTown(w, Array(count).fill(1450), 130);
  expect(s.transition?.kind).toBe("clear");
});

it.each([2, 8])("crosses the temporary town bridge with %i players without abandoning the holders", count => {
  const w = field(count);
  setupPark(w, 3, undefined, false, "town");
  const s = w.park!;
  const holders = s.level.switches![0].need;
  expect(slabs(s, 0)[2].disabled).toBe(true);
  const staging = [...Array(holders).fill(555), ...Array(count - holders).fill(582)];
  driveTown(w, staging, 160);
  expect(s.signals.A).toBe(true);
  driveTown(w, [...Array(holders).fill(555), ...Array(count - holders).fill(1070)], 225);
  expect(s.signals.B).toBe(true);
  driveTown(w, Array(count).fill(1180), 220);
  expect(s.signals.A).toBe(false);
  expect(slabs(s, w.t)[2].disabled).toBe(false);
  expect(w.players.every(p => p.x > 1100)).toBe(true);
  expect(s.transition).toBeUndefined();
});

it("matches only the intended town cargo to each receiving pad", () => {
  const w = field(8);
  setupPark(w, 4, undefined, false, "town");
  const s = w.park!;
  s.cargo["●"] = 673;
  tick(w, animalPark, new Map());
  expect(s.signals["◆"]).toBe(false);
  s.cargo["●"] = 1110;
  s.cargo["◆"] = 660;
  tick(w, animalPark, new Map());
  expect(s.signals).toEqual({ "◆": true, "●": true });
  expect(s.door).toBe(false);
});


it.each([2, 8])("delivers both matching crates and escapes with %i coordinated players", count => {
  const w = field(count);
  setupPark(w, 4, undefined, false, "town");
  const s = w.park!;
  const team = Array.from({ length: count }, (_, i) => i);
  driveTown(w, Array(count).fill(671), 240);
  expect(s.signals["◆"]).toBe(true);
  expect(s.signals["●"]).toBe(false);
  driveTown(w, Array(count).fill(835), 75, team);
  driveTown(w, Array(count).fill(1112), 230);
  expect(s.signals["●"]).toBe(true);
  driveTown(w, Array(count).fill(1265), 80, team);
  driveTown(w, Array(count).fill(1278), 16);
  driveTown(w, Array(count).fill(1382), 75, team);
  expect(s.keys[0].owner).toBeDefined();
  driveTown(w, Array(count).fill(1518), 80);
  expect(s.transition?.kind).toBe("clear");
});


it.each([2, 4, 8])("the elevator waits for the exact full team and carries every rider", count => {
  const w = field(count);
  setupPark(w, 0, undefined, false, "city");
  const s = w.park!, lift = s.level.platforms[1];
  for (const p of w.players.slice(0, -1)) Object.assign(p, { x: 560, y: lift.y });
  w.players[count - 1].x = 445;
  for (let i = 0; i < 150; i++) tick(w, animalPark, new Map());
  expect(s.liftLoads[1]).toBe(count - 1);
  expect(slabs(s, w.t)[1].y).toBe(lift.y);
  Object.assign(w.players[count - 1], { x: 565, y: lift.y });
  for (let i = 0; i < 170; i++) tick(w, animalPark, new Map());
  expect(s.liftLoads[1]).toBe(count);
  expect(slabs(s, w.t)[1].y).toBeLessThan(480);
  for (const p of w.players) expect(s.runners[p.id].rides & 2).toBe(2);
});

it("spawns distinct teams and requires both teams to signal before opening the city exit", () => {
  const w = field(8);
  setupPark(w, 3, undefined, false, "city");
  const s = w.park!;
  expect(w.players.filter(p => p.x < 800)).toHaveLength(4);
  expect(w.players.filter(p => p.x > 800)).toHaveLength(4);
  const [a, b] = s.level.switches!;
  Object.assign(w.players[0], { x: a.x + 25, y: a.y });
  tick(w, animalPark, new Map());
  expect(s.signals).toEqual({ A: true, B: false });
  Object.assign(w.players[4], { x: b.x + 25, y: b.y });
  tick(w, animalPark, new Map());
  expect(s.signals).toEqual({ A: true, B: true });
  expect(s.door).toBe(false);
});


it.each([2, 4, 8])("playtest: traffic can be stopped and the last player can leave the switch (%i players)", count => {
  const w = field(count);
  setupPark(w, 1, undefined, false, "city");
  const s = w.park!;
  driveTown(w, [523, ...Array(count - 1).fill(928)], 290);
  expect(s.transition).toBeUndefined();
  expect(s.signals.B).toBe(true);
  expect(w.players[0].x).toBeLessThan(565);
  driveTown(w, Array(count).fill(1100), 180);
  expect(s.signals.A).toBe(false);
  expect(s.signals.B).toBe(true);
  expect(w.players.every(p => p.x > 1000)).toBe(true);
});

it("playtest: the delivery cannot be completed by jumping away from an undocked crate", () => {
  const w = field(2, 3), s = w.park!;
  driveTown(w, [870, 870], 275);
  expect(s.boxX).toBeGreaterThan(880);
  driveTown(w, [929, 929], 60, [0, 1]);
  expect(w.players.every(p => Math.abs(p.y - 644) < 2)).toBe(true);
  driveTown(w, [925, 925], 10);
  driveTown(w, [1045, 1045], 60, [0, 1]);
  expect(w.players.every(p => Math.abs(p.y - 574) < 2)).toBe(true);
  driveTown(w, [1130, 1130], 45);
  expect(s.keys[0].owner).toBeDefined();
  const [x, y] = s.level.exit;
  s.boxX = 850;
  for (const p of w.players) Object.assign(p, { x, y });
  tick(w, animalPark, new Map());
  expect(s.door).toBe(false);
});

it("scrolls a long rooftop without leaving the last player behind", () => {
  expect(parkCameraTarget(2660, [{ x: 450 }, { x: 650 }])).toBe(0);
  expect(parkCameraTarget(2660, [{ x: 1300 }, { x: 1450 }])).toBe(500);
  expect(parkCameraTarget(2660, [{ x: 1990 }, { x: 2400 }])).toBe(1060);
  expect(parkCameraTarget(2660, [{ x: 105 }, { x: 1400 }])).toBe(5);
});

it("the extended rooftop has a second cooperative lock after the crane", () => {
  const w = field(2);
  setupPark(w, 5, undefined, false, "city");
  const s = w.park!;
  s.signals.A = true;
  for (const key of s.keys) key.owner = 0;
  for (const p of w.players) {
    Object.assign(p, { x: 2080, y: 424 });
    s.runners[p.id].rides = (1 << 2) | (1 << 4);
  }
  w.players[1].x = 1945;
  tick(w, animalPark, new Map());
  expect(s.door).toBe(false);
  driveTown(w, [2080, 2070], 55);
  expect(s.signals.B).toBe(true);
  expect(s.door).toBe(true);
  driveTown(w, [2150, 2150], 25);
  driveTown(w, [2340, 2340], 75, [0, 1]);
  driveTown(w, [2510, 2510], 75);
  expect(s.transition?.kind).toBe("clear");
});