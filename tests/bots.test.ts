import { test, expect } from "vitest";
import { botInput, createBrain } from "../apps/server/bots";
import { games, playableGameIds } from "../packages/shared/registry";
import { newWorld, tick } from "../packages/shared/physics";
import { supportsBots, type GameId, type World } from "../packages/shared/model";
import { setupKitchen } from "../games/animal-kitchen";

const seats = Array.from({ length: 4 }, (_, id) => ({
  id,
  name: "Bot " + id,
  online: true,
  ready: true,
  bot: true,
}));
test.each(["sumo", "color"] as const)(
  "%s bots play using ordinary inputs",
  (id: GameId) => {
    const game = games[id],
      w = newWorld(seats, "Đảo nổi", 3, game);
    const brains = seats.map((p) => createBrain(7 + p.id * 991));
    expect(new Set(brains.map((b) => b.aggression)).size).toBe(seats.length);
    const origins = w.players.map((p) => ({ x: p.x, y: p.y }));
    let opened = 0;
    for (let i = 0; i < 900 && !w.done; i++) {
      const inputs = new Map(
        w.players.map((p, j) => [p.id, botInput(id, w, p, brains[j])] as const),
      );
      if (i === 0)
        opened = new Set(
          [...inputs.values()].map(
            (v) => v.x.toFixed(4) + "," + v.y.toFixed(4),
          ),
        ).size;
      for (const v of inputs.values())
        expect(Math.hypot(v.x, v.y)).toBeLessThanOrEqual(1 + 1e-9);
      tick(w, game, inputs);
    }
    expect(opened).toBeGreaterThan(1);
    expect(
      w.players.every(
        (p, i) => Math.hypot(p.x - origins[i].x, p.y - origins[i].y) > 25,
      ),
    ).toBe(true);
    if (id === "color") expect(w.players.every((p) => p.score > 10)).toBe(true);
  },
);

function exerciseBots(id: GameId, w: World, seconds: number) {
  const starts = w.players.map(({ x, y }) => ({ x, y }));
  const brains = w.players.map(p => createBrain(701 + p.id));
  const movement = starts.map(() => 0);
  for (let frame = 0; frame < 60 * seconds && !w.done; frame++) {
    const inputs = new Map(w.players.map((p, i) => [p.id, botInput(id, w, p, brains[i])]));
    tick(w, games[id], inputs);
    w.players.forEach((p, i) => {
      movement[i] = Math.max(movement[i], Math.hypot(p.x - starts[i].x, p.y - starts[i].y));
    });
  }
  return movement;
}

test.each(playableGameIds.filter(id => id !== "animal-park"))("%s bots move during an actual round", id => {
  expect(supportsBots(id)).toBe(true);
  const w = newWorld(seats, "Đảo nổi", 201, games[id]);
  for (let phase = 0; w.zombie && w.zombie.stage !== "battle" && phase < 8; phase++) {
    w.t = w.zombie.until;
    tick(w, games[id], new Map());
  }
  const movement = exerciseBots(id, w, 30);
  const minimum = w.symbol || w.forklift ? .8 : 25;
  expect(movement.every(travel => travel > minimum)).toBe(true);
  if (w.forklift) expect(Object.values(w.forklift.trucks).every(truck => truck.totalDelivered > 0)).toBe(true);
  if (w.kitchen) expect(w.kitchen.kitchens[0].stats.served).toBeGreaterThan(0);
  if (w.zombie) expect(w.zombie.kills).toBeGreaterThan(0);
});

test("kitchen bots serve orders in both Garden Lodge kitchens", () => {
  const w = newWorld(seats, "Đảo nổi", 38, games["animal-kitchen"]);
  setupKitchen(w, "garden-lodge", "battle");
  exerciseBots("animal-kitchen", w, 45);
  expect(w.kitchen!.kitchens.every(room => room.stats.served > 0)).toBe(true);
});
