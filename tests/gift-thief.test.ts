import { describe, expect, it } from "vitest";
import { newWorld, tick } from "../packages/shared/physics";
import { maps, neutral } from "../packages/shared/model";
import { giftBot, giftResults, giftThief, supplyTimes } from "../games/gift-thief";

function match(count = 2) {
  return newWorld(Array.from({ length: count }, (_, id) => ({ id, name: "P" + id, online: true, ready: true })), maps[0], 2405, giftThief);
}
describe("Gift Thief", () => {
  it.each([[2, 2], [8, 4], [12, 6]])("telegraphs randomized supply on both banks for %i seats", (count, drops) => {
    const w = match(count), s = w.gift!;
    w.t = 8.95;
    tick(w, giftThief, new Map(), .1);
    expect(s.powers).toHaveLength(0);
    expect(s.supply.beacons).toHaveLength(drops);
    const first = s.supply.beacons[0];
    const original = s.supply.beacons.map(({ x, y }) => [x, y]);
    expect(s.supply.beacons.filter(p => p.x < -85)).toHaveLength(drops / 2);
    expect(s.supply.beacons.filter(p => p.x > 85)).toHaveLength(drops / 2);
    expect(s.supply.beacons.every(p => Math.abs(p.y) < s.height - 60)).toBe(true);
    w.t = supplyTimes[0] - .05;
    tick(w, giftThief, new Map(), .1);
    expect(s.powers).toHaveLength(drops);
    expect(s.supply.beacons).toHaveLength(0);
    Object.assign(w.players[0], { x: first.x, y: first.y });
    tick(w, giftThief, new Map());
    expect(s.runners[w.players[0].id].item).toBe(first.kind);
    expect(s.powers).toHaveLength(drops - 1);
    w.t = s.supply.expires;
    tick(w, giftThief, new Map());
    expect(s.powers).toHaveLength(0);
    expect(s.supply.arrives).toBe(supplyTimes[1]);
    w.t = supplyTimes[1] - 2.95;
    tick(w, giftThief, new Map());
    expect(s.supply.beacons.map(({ x, y }) => [x, y])).not.toEqual(original);
  });
  it("claims each box once, banks it, and transfers it without duplicating the score", () => {
    const w = match(), s = w.gift!, [a, b] = w.players;
    s.ground = [{ x: -150, y: 0, id: 100, kind: "gold", value: 5 }];
    for (const p of [a, b]) Object.assign(p, s.ground[0] && { x: -150, y: 0 });
    const pick = { ...neutral(), action: true };
    tick(w, giftThief, new Map([[a.id, pick], [b.id, pick]]));
    expect(s.runners[b.id].hand).toHaveLength(0);
    Object.assign(a, s.runners[a.id].base);
    tick(w, giftThief, new Map());
    expect(a.score).toBe(5);
    Object.assign(b, s.runners[a.id].base);
    tick(w, giftThief, new Map([[b.id, pick]]));
    expect(a.score).toBe(0);
    expect(b.score).toBe(0);
    expect(s.runners[b.id].hand[0].id).toBe(100);
    Object.assign(b, s.runners[b.id].base);
    tick(w, giftThief, new Map());
    expect(giftResults(w)[0]).toMatchObject({ id: b.id, score: 5, stolen: 1 });
  });
  it("applies dash, punch cooldown, drop and stun immunity; ends without banking carried gifts", () => {
    const w = match(), s = w.gift!, [a, b] = w.players;
    Object.assign(a, { x: -220, y: 0 });
    Object.assign(b, { x: -230, y: 0 });
    s.runners[b.id].hand.push({ id: 205, kind: "small", value: 1, x: 0, y: 0 });
    tick(w, giftThief, new Map([[a.id, { ...neutral(), x: 1, kitchenDash: true, kitchenThrow: true }]]));
    expect(a.vx).toBeGreaterThan(450);
    expect(a.cool).toBe(3);
    expect(s.ground.some(g => g.id === 205)).toBe(true);
    expect(s.runners[b.id].stun).toBeGreaterThan(w.t + .55);
    w.t += .8;
    s.runners[a.id].punch = 0;
    tick(w, giftThief, new Map([[a.id, { ...neutral(), kitchenThrow: true }]]));
    expect(s.runners[b.id].stun).toBeLessThan(w.t);
    s.runners[b.id].hand.push({ id: 206, kind: "giant", value: 8, x: 0, y: 0 });
    Object.assign(b, s.runners[b.id].base);
    w.t = w.limit;
    tick(w, giftThief, new Map());
    expect(w.done).toBe(true);
    expect(b.score).toBe(0);
  });
  it.each([8, 12])("runs a complete 120s simulation with %i bots and preserves unique boxes", count => {
    const w = match(count);
    const s = w.gift!;
    for (let i = 0; i < 7205 && !w.done; i++) {
      tick(w, giftThief, new Map(w.players.map(p => [p.id, giftBot(w, p, p.id % 7)])));
    }
    expect(w.done).toBe(true);
    expect(Math.max(...w.players.map(p => p.score))).toBeGreaterThan(5);
    const boxes = [...s.ground, ...Object.values(s.runners).flatMap(r => [...r.hand, ...r.stock])];
    expect(new Set(boxes.map(g => g.id)).size).toBe(boxes.length);
    expect(giftResults(w)).toHaveLength(count);
  });
});

