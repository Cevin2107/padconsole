import { test, expect } from "vitest";
import { botInput, createBrain } from "../apps/server/bots";
import { games } from "../packages/shared/registry";
import { newWorld, tick } from "../packages/shared/physics";
import type { GameId } from "../packages/shared/model";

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
