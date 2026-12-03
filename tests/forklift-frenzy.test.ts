import { describe, expect, it } from "vitest";
import {
  forkliftBot,
  forkliftFrenzy,
  type Cargo,
} from "../games/forklift-frenzy";
import { neutral, type Input } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";

function match(count = 2) {
  return newWorld(
    Array.from({ length: count }, (_, id) => ({
      id,
      name: "Driver " + id,
      ready: true,
      online: true,
    })),
    "Đảo nổi",
    42,
    forkliftFrenzy,
  );
}
function box(id: number, x: number, y: number, z = 0): Cargo {
  return {
    id,
    kind: 0,
    value: 1,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    stable: 0,
    tilt: 0,
  };
}

describe("Forklift Frenzy", () => {
  it("picks up a pallet once, moves it with the forks and scores only after landing", () => {
    const w = match(),
      s = w.forklift!,
      [player] = w.players;
    const bay = s.bays[0];
    player.x -= Math.cos(bay.angle) * 1.4;
    player.y -= Math.sin(bay.angle) * 1.4;
    const cargo = box(99, bay.x, bay.y);
    s.next = Infinity;
    s.cargo = [cargo];
    const step = (steps: number, cmd: Partial<Input> = {}) => {
      for (let i = 0; i < steps; i++)
        tick(
          w,
          forkliftFrenzy,
          new Map([[player.id, { ...neutral(), ...cmd }]]),
        );
    };
    step(45, { forkUp: true });
    expect(cargo.owner).toBe(player.id);
    expect(cargo.z).toBeGreaterThan(1);
    expect(player.score).toBe(0);
    for (let i = 0; i < 60 && cargo.owner !== undefined; i++)
      step(1, { forkDown: true });
    expect(cargo.owner).toBeUndefined();
    expect(player.score).toBe(0);
    step(27);
    expect(player.score).toBe(0);
    step(4);
    expect(player.score).toBe(1);
    step(75);
    expect(player.score).toBe(1);
    expect(s.cargo).toHaveLength(0);
  });

  it("lets a bot recover an aligned pallet dropped beside a rack", () => {
    const w = match(),
      s = w.forklift!,
      [driver] = w.players;
    const cargo = box(99, -8, 4.1);
    driver.x = cargo.x + 1.4;
    driver.y = cargo.y;
    s.trucks[driver.id].angle = Math.PI;
    s.cargo = [cargo];
    s.next = Infinity;
    tick(w, forkliftFrenzy, new Map());
    expect(s.trucks[driver.id].target).toBe(cargo.id);
    tick(w, forkliftFrenzy, new Map([[driver.id, forkliftBot(w, driver)]]));
    expect(cargo.owner).toBe(driver.id);
  });

  it("does not pick up remote cargo and lands an airborne pallet on a stack", () => {
    const w = match(),
      s = w.forklift!;
    const lower = box(91, 11, 0),
      upper = box(92, 11, 0, 2);
    s.cargo = [lower, upper];
    s.next = Infinity;
    for (let i = 0; i < 90; i++)
      tick(w, forkliftFrenzy, new Map([[0, { ...neutral(), forkUp: true }]]));
    expect(upper.owner).toBeUndefined();
    expect(upper.on).toBe(lower.id);
    expect(upper.z).toBeCloseTo(0.85);
  });

  it("starts 12 players with distinct delivery bays and cargo identifiers", () => {
    const w = match(12),
      s = w.forklift!;
    expect(new Set(s.bays.map((b) => b.x + "/" + b.y)).size).toBe(12);
    expect(new Set(s.cargo.map((c) => c.id)).size).toBe(s.cargo.length);
    const inputs = new Map(
      w.players.map((p) => [p.id, { ...neutral(), y: p.y < 0 ? 1 : -1 }]),
    );
    for (let i = 0; i < 600; i++) tick(w, forkliftFrenzy, inputs);
    expect(w.players.every((p) => Number.isFinite(p.x + p.y))).toBe(true);
    expect(s.cargo.every((c) => Number.isFinite(c.x + c.y + c.z))).toBe(true);
  });

  it("spreads all sizes across the perimeter and clears racks for busy rooms", () => {
    const corners = [
      { x: -12.5, y: 7.7 },
      { x: 12.5, y: -7.7 },
    ];
    expect(match(2).forklift!.bays).toMatchObject(corners);
    for (let size = 2; size <= 12; size++) {
      const { bays, racks } = match(size).forklift!;
      expect(racks).toHaveLength(size <= 4 ? 4 : size <= 7 ? 2 : 0);
      for (const [i, bay] of bays.entries()) {
        expect(Math.abs(bay.x) === 12.5 || Math.abs(bay.y) === 7.7).toBe(true);
        for (const other of bays.slice(i + 1))
          expect(
            Math.hypot(bay.x - other.x, bay.y - other.y),
          ).toBeGreaterThanOrEqual(6.25);
      }
    }
    const w = match(3);
    w.t = 90 - 1 / 60;
    tick(w, forkliftFrenzy, new Map());
    expect(w.forklift!.bays).toMatchObject(corners);
    expect(w.forklift!.bays.map((b) => b.id)).toEqual(
      w.players.filter((p) => p.alive).map((p) => p.id),
    );
  });

  it("scales central supply and eliminates one player after each 90-second round", () => {
    const w = match(4),
      s = w.forklift!;
    const [first, second, third, fourth] = w.players;
    expect(s.cargo).toHaveLength(6);
    expect(
      s.cargo.every((c) => Math.abs(c.x) <= 3.9 && Math.abs(c.y) < 3),
    ).toBe(true);
    expect(match(12).forklift!.cargo).toHaveLength(18);
    expect(w.limit).toBe(270);
    s.trucks[first.id].delivered = 3;
    s.trucks[first.id].totalDelivered = 3;
    s.trucks[second.id].delivered = 2;
    s.trucks[third.id].delivered = 1;
    fourth.score = 10; // Fewer deliveries takes precedence over cargo value.
    w.t = 89;
    for (let i = 0; i < 59; i++) tick(w, forkliftFrenzy, new Map());
    expect(s.eliminated).toEqual([]);
    tick(w, forkliftFrenzy, new Map());
    expect(s.eliminated).toEqual([fourth.id]);
    expect(s.roundEnd).toBe(180);
    expect(s.cargo).toHaveLength(5);
    expect(s.trucks[first.id].delivered).toBe(0);
    expect(s.trucks[first.id].totalDelivered).toBe(3);

    third.score = 2;
    s.trucks[first.id].delivered = 1;
    w.t = 180 - 1 / 60;
    tick(w, forkliftFrenzy, new Map());
    expect(s.eliminated).toEqual([fourth.id, second.id]);
    expect(s.cargo).toHaveLength(3);
    expect(w.done).toBe(false);

    s.trucks[first.id].delivered = 1;
    w.t = 270 - 1 / 60;
    tick(w, forkliftFrenzy, new Map());
    expect(w.done).toBe(true);
    expect(w.players.filter((p) => p.alive)).toEqual([first]);
    expect(w.players.map((p) => forkliftFrenzy.rank(p, w))).toEqual([
      -1, -3, -2, -4,
    ]);
  });
});
