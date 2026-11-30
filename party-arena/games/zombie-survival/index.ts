import { type Module, random, dist } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import {
  defaults,
  entity,
  walk,
  shot,
  credit,
} from "../../packages/shared/arcade-rules";
export const zombie: Module = {
  ...defaults,
  id: "zombie",
  title: "Đêm nấm tím",
  description:
    "Nấm tím đuổi theo người gần nhất. Bắn bào tử, giữ khoảng cách và sống sót đến bình minh.",
  action: "BÀO TỬ",
  icon: "1f344",
  seconds: 50,
  init(w) {
    w.nextItem = 0;
  },
  move(p, i, w, dt) {
    walk(p, i, w, dt);
    if (i.action && !p.cool) {
      shot(w, p, "spore", 550);
      p.cool = 0.45;
    }
  },
  update(w, dt) {
    fence(w);
    if (w.t >= w.nextItem) {
      const a = random(w) * Math.PI * 2;
      w.entities.push(
        entity("enemy", 400 * Math.cos(a), 400 * Math.sin(a), 21, 999),
      );
      w.nextItem = w.t + Math.max(0.65, 2 - w.t * 0.025);
    }
    for (const e of w.entities.filter((e) => e.kind === "enemy")) {
      const p = w.players
        .filter((p) => p.alive)
        .sort((a, b) => dist(a, e) - dist(b, e))[0];
      if (!p) break;
      const d = dist(e, p) || 1;
      e.x += ((p.x - e.x) / d) * dt * 95;
      e.y += ((p.y - e.y) / d) * dt * 95;
      if (d < 39 && w.t - p.hit > 1) {
        p.hit = w.t;
        p.ko++;
        if (p.ko >= 3) {
          p.alive = false;
          p.outAt = w.t;
        }
      }
    }
    for (const b of w.entities.filter((e) => e.kind === "spore")) {
      b.life -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const e = w.entities.find(
        (e) => e.kind === "enemy" && e.life > 0 && dist(e, b) < 33,
      );
      if (e) {
        b.life = e.life = 0;
        credit(w, b.owner);
      }
    }
    w.entities = w.entities.filter((e) => e.life > 0);
    w.done = !w.players.some((p) => p.alive);
  },
  rank: (p) => (p.alive ? 1000 : p.outAt) + p.score,
};
