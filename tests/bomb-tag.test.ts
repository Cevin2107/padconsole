import { describe, expect, it } from "vitest";
import { bombTag, tagRules } from "../games/bomb-tag";
import { newWorld, tick } from "../packages/shared/physics";
import { maps } from "../packages/shared/model";
import { botInput, createBrain } from "../apps/server/bots";

const make = (size: number) =>
  newWorld(
    Array.from({ length: size }, (_, id) => ({
      id,
      name: "P" + id,
      ready: true,
      online: true,
    })),
    maps[0],
    147,
    bombTag,
  );
describe("Bomb Tag", () => {
  it.each([2, 4, 8, 12])("spawns %i without any overlapping players", (n) => {
    const w = make(n);
    expect(w.tag!.expires).toBeGreaterThanOrEqual(10);
    expect(w.tag!.expires).toBeLessThanOrEqual(20);
    for (const [i, a] of w.players.entries())
      for (const b of w.players.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(
          2 * tagRules.radius,
        );
  });
  it("transfers one bomb per tick, retains the fuse and protects previous carriers", () => {
    const w = make(4),
      s = w.tag!;
    w.holder = 0;
    const fuse = s.expires;
    w.players.forEach((p) => {
      p.x = p.y = 0;
    });
    tick(w, bombTag, new Map());
    expect(w.holder).toBe(1);
    expect(s.passes).toEqual({ 0: 1 });
    w.players.forEach((p) => {
      p.x = p.y = 0;
    });
    tick(w, bombTag, new Map());
    expect(w.holder).toBe(2);
    expect(s.passes).toEqual({ 0: 1, 1: 1 });
    expect(s.expires).toBe(fuse);
  });
  it("hands off an offline carrier and eliminates just one player per fuse", () => {
    const w = make(4);
    const offline = w.players.find((p) => p.id === w.holder)!;
    offline.online = false;
    tick(w, bombTag, new Map());
    const next = w.holder;
    expect(next).not.toBe(offline.id);
    w.t = w.tag!.expires;
    tick(w, bombTag, new Map());
    expect(w.players.filter((p) => !p.alive).map((p) => p.id)).toEqual([next]);
    expect(w.holder).toBe(-1);
    for (let i = 0; i < 119; i++) tick(w, bombTag, new Map());
    expect(w.holder).toBe(-1);
    tick(w, bombTag, new Map(), 0.04);
    expect(w.tag!.round).toBe(2);
  });
  it("dashes twice as fast diagonally, respects cooldown and clamps into a shrinking arena", () => {
    const w = make(4),
      p = w.players.find((v) => v.id !== w.holder)!;
    tick(w, bombTag, new Map([[p.id, { x: 1, y: 1, action: true }]]));
    expect(Math.hypot(p.vx, p.vy)).toBeCloseTo(tagRules.speed * 2);
    expect(p.cool).toBe(3);
    for (let i = 0; i < 15; i++) tick(w, bombTag, new Map());
    expect(p.dash).toBeCloseTo(0);
    expect(p.cool).toBeCloseTo(2.75);
    w.tag!.scale = w.tag!.targetScale = 0.55;
    p.x = 1000;
    tick(w, bombTag, new Map([[p.id, { x: 1, y: 0, action: true }]]));
    expect(p.x).toBeLessThanOrEqual(tagRules.x * 0.55 - tagRules.radius);
    expect(p.alive).toBe(true);
  });
  it("plays out a full 12-bot match and starts over with clean state", () => {
    const w = make(12),
      brains = w.players.map((p) => createBrain(p.id + 1));
    for (let i = 0; i < 18000 && !w.done; i++)
      tick(
        w,
        bombTag,
        new Map(
          w.players.map((p) => [
            p.id,
            botInput("bomb-tag", w, p, brains[p.id]),
          ]),
        ),
      );
    expect(w.done).toBe(true);
    expect(w.players.filter((p) => p.alive)).toHaveLength(1);
    expect(w.tag!.round).toBe(11);
    expect(
      Object.values(w.tag!.passes).reduce((a, b) => a + b, 0),
    ).toBeGreaterThan(0);
    expect(make(12).tag!.passes).toEqual({});
  });
});
