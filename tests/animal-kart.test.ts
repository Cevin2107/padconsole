import { describe, expect, it } from "vitest";
import { animalKart, kartBot, setupKart } from "../games/animal-kart";
import { kartRules } from "../games/animal-kart/config";
import {
  chooseTrack,
  courses,
  gate,
  project,
  recommended,
  tracks,
} from "../games/animal-kart/tracks";
import { maps, type Input } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";

const make = (count: number, map: string) => {
  const w = newWorld(
    Array.from({ length: count }, (_, id) => ({
      id,
      name: "Kart " + id,
      online: true,
      ready: true,
    })),
    maps[0],
    8,
    animalKart,
  );
  setupKart(w, map);
  return w;
};

it("scatters race events to spaced road shoulders and leaves the centerline clear", () => {
  for (const map of tracks) {
    const layouts = new Set<string>();
    for (const seed of [8, 81819, 33103, 25082]) {
      const w = make(8, map.id);
      w.seed = seed;
      w.t = 7;
      animalKart.update(w, 1 / 60);
      const traps = w.kart!.trackTraps!;
      expect(traps.length).toBeGreaterThan(0);
      expect(traps.length).toBeLessThanOrEqual(3);
      traps.forEach((trap, i) => {
        expect(project(trap.x, trap.y, courses[map.id]).distance).toBeGreaterThan(trap.radius);
        for (const other of traps.slice(0, i))
          expect(Math.hypot(trap.x - other.x, trap.y - other.y)).toBeGreaterThanOrEqual(200);
      });
      layouts.add(JSON.stringify(traps.map(({ x, y }) => [x, y])));
    }
    expect(layouts.size).toBe(4);
  }
});
describe("Animal Kart", () => {
  it("passes only valid ballots and resolves ties without exceeding capacity", () => {
    expect(recommended(tracks[0], 2)).toBe(true);
    expect(recommended(tracks[0], 12)).toBe(false);
    expect(chooseTrack({ 0: "sunny", 1: "neon" }, 12, () => 0)).toBe("neon");
    expect(chooseTrack({ 0: "sunny", 1: "ice" }, 2, () => 0.99)).toBe("ice");
    expect(chooseTrack({ 0: "random" }, 12, () => 0.99)).toBe("rainbow");
  });
  it.each(tracks.map((map) => [map.id, map.max] as const))(
    "%s starts without overlaps and a full bot grid produces a winner",
    (map, count) => {
      const w = make(count, map);
      for (const [i, p] of w.players.entries())
        for (const other of w.players.slice(i + 1))
          expect(Math.hypot(p.x - other.x, p.y - other.y)).toBeGreaterThan(
            kartRules.radius * 2,
          );
      for (let i = 0; i < kartRules.seconds * 60 + 2 && !w.done; i++)
        tick(
          w,
          animalKart,
          new Map(w.players.map((p) => [p.id, kartBot(w, p)])),
        );
      const cars = Object.values(w.kart!.cars);
      expect(w.done).toBe(true);
      expect(cars.find((p) => p.rank === 1)?.finished).toBeGreaterThan(0);
      expect(new Set(cars.map((p) => p.rank)).size).toBe(count);
      expect(w.kart!.finalLap).toBe(true);
    },
  );
  it("rejects a skipped gate and a backwards start-line crossing", () => {
    const w = make(2, "sunny"),
      p = w.players[0],
      car = w.kart!.cars[p.id],
      path = courses.sunny;
    const moveAcross = (i: number, sign: number) => {
      const [x, y] = path[i],
        [nx, ny] = path[(i + 1) % path.length];
      const a = Math.atan2(ny - y, nx - x),
        vx = Math.cos(a) * sign,
        vy = Math.sin(a) * sign;
      car.previous = [x - vx * 5, y - vy * 5];
      p.x = x + vx * 5;
      p.y = y + vy * 5;
      animalKart.update(w, 1 / 60);
    };
    moveAcross(gate(2), 1);
    expect(car.checkpoint).toBe(0);
    moveAcross(0, -1);
    expect(car.lap).toBe(0);
    moveAcross(0, 1);
    expect(car.lap).toBe(1);
    expect(car.checkpoint).toBe(1);
    moveAcross(gate(2), 1);
    expect(car.checkpoint).toBe(1);
    moveAcross(0, 1);
    expect(car.lap).toBe(1);
    expect(car.missedLapAt).toBe(w.t);
  });
  it("credits a phone-driven lap across the shoulder and the edge of the painted finish", () => {
    const w = make(2, "sunny");
    const [driver, spare] = w.players;
    const car = w.kart!.cars[driver.id];
    const path = courses.sunny,
      map = tracks[0];
    Object.assign(spare, { x: 950, y: 540, online: false });
    for (let node = 0; node <= map.nodes.length; node++) {
      const index = gate(node % map.nodes.length);
      const [x, y] = path[index];
      const a = path[(index + path.length - 1) % path.length],
        b = path[(index + 1) % path.length];
      const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const dx = Math.cos(angle),
        dy = Math.sin(angle);
      const shoulder = index === 0 ? map.width / 2 + 9 : map.width * 0.69;
      Object.assign(driver, {
        x: x - dx * 3 - dy * shoulder,
        y: y - dy * 3 + dx * shoulder,
        vx: dx * 230,
        vy: dy * 230,
      });
      Object.assign(car, { angle, speed: 230 });
      const input = { x: 0, y: 0, gas: true, action: false };
      for (let frame = 0; frame < 5; frame++)
        tick(w, animalKart, new Map([[driver.id, input]]));
      expect(car.checkpoint).toBe((node + 1) % map.nodes.length);
    }
    expect(car.lap).toBe(2);
    expect(car.best).toBeGreaterThan(0);
  });

  it("recognizes re-entry just past an approached checkpoint, without giving credit for a missed sector", () => {
    const w = make(2, "sunny");
    const p = w.players[0],
      c = w.kart!.cars[p.id];
    const path = courses.sunny;
    c.checkpoint = 4;
    c.lap = 1;
    const index = gate(4);
    const [x, y] = path[index];
    const a = path[index - 1],
      b = path[index + 1];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const position = (along: number, lateral: number): [number, number] => [
      x + dx * along - dy * lateral,
      y + dy * along + dx * lateral,
    ];
    const move = (from: [number, number], to: [number, number]) => {
      c.previous = from;
      [p.x, p.y] = to;
      animalKart.update(w, 1 / 60);
    };
    move(position(16, 115), position(23, 30));
    expect(c.checkpoint).toBe(4);
    move(position(-38, 30), position(-30, 33));
    move(position(-8, 110), position(8, 110));
    expect(c.checkpoint).toBe(4);
    move(position(12, 90), position(23, 55));
    expect(c.checkpoint).toBe(5);
  });

  it("drifts, releases turbo, brakes into reverse and clears input offline", () => {
    const w = make(2, "sunny"),
      p = w.players[0],
      car = w.kart!.cars[0];
    const input: Input = { x: 1, y: 0, gas: true, drift: true, action: false };
    car.speed = 210;
    for (let i = 0; i < 60; i++) {
      [p.x, p.y] = courses.sunny[15];
      tick(w, animalKart, new Map([[0, input]]));
    }
    expect(car.drift).toBeGreaterThan(0.65);
    tick(w, animalKart, new Map([[0, { ...input, drift: false }]]));
    expect(car.turbo).toBeGreaterThan(w.t);
    for (let i = 0; i < 100; i++)
      tick(
        w,
        animalKart,
        new Map([[0, { ...input, brake: true, drift: false, x: 0 }]]),
      );
    expect(car.speed).toBeLessThan(0);
    p.online = false;
    tick(w, animalKart, new Map([[0, input]]));
    expect(car.speed).toBe(0);
  });
  it("allocates an item box at most once, uses EMP in range, and respawns a falling car", () => {
    const w = make(2, "rainbow"),
      [p, q] = w.players,
      state = w.kart!,
      car = state.cars[p.id],
      other = state.cars[q.id];
    const box = state.pickups.find((entry) => entry.kind === "box")!;
    p.x = q.x = box.x;
    p.y = q.y = box.y;
    tick(w, animalKart, new Map());
    expect([car.item, other.item].filter(Boolean)).toHaveLength(1);
    expect(box.at).toBeGreaterThan(w.t);
    car.item = "emp";
    tick(w, animalKart, new Map([[0, { x: 0, y: 0, action: true }]]));
    expect(other.stuck).toBeGreaterThan(w.t);
    expect(car.used).toBe(1);
    car.checkpoint = 3;
    car.lap = 1;
    car.falling = w.t + kartRules.respawn;
    for (let i = 0; i < 92; i++) tick(w, animalKart, new Map());
    expect(car.falling).toBe(0);
    expect(car.checkpoint).toBe(3);
  });
});
it("warns before track hazards hit, cycles their types, and reports collisions", () => {
  const w = make(2, "sunny"),
    s = w.kart!,
    [a, b] = w.players;
  w.t = 7;
  animalKart.update(w, 1 / 60);
  const trap = s.trackTraps![0];
  expect(trap.kind).toBe("lightning");
  expect(trap.warn).toBeGreaterThan(w.t);
  Object.assign(a, { x: trap.x, y: trap.y });
  animalKart.update(w, 1 / 60);
  expect(s.cars[a.id].impact).toBeUndefined();
  w.t = trap.warn + 0.03;
  animalKart.update(w, 1 / 60);
  expect(s.cars[a.id].impact?.kind).toBe("SẤM SÉT");
  w.t = s.nextTrap!;
  animalKart.update(w, 1 / 60);
  expect(s.trackTraps![0].kind).toBe("rocks");
  w.t = s.nextTrap!;
  animalKart.update(w, 1 / 60);
  expect(s.trackTraps![0].kind).toBe("oil");
  Object.assign(a, { x: 600, y: 500, vx: 245, vy: 0 });
  Object.assign(b, { x: 629, y: 500, vx: 0, vy: 0 });
  animalKart.update(w, 1 / 60);
  expect(s.cars[b.id].impact?.kind).toBe("Va chạm xe");
  expect(b.vx).toBeGreaterThan(50);
});
