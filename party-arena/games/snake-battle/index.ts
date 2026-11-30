import { type Module, scatter, dist } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import { defaults, entity } from "../../packages/shared/arcade-rules";
export const snake: Module = {
  ...defaults,
  id: "snake",
  title: "Đuôi sao",
  description:
    "Ăn sao để ghi điểm và để lại vệt đuôi. Tránh đuôi đối thủ để giữ điểm.",
  action: "LƯỚT",
  icon: "1f40d",
  seconds: 45,
  pad: "dpad",
  init(w) {
    w.nextItem = 0;
    w.items = Array.from({ length: 7 }, () => ({ ...scatter(w), kind: "gem" }));
  },
  update(w, dt) {
    fence(w);
    for (const t of w.entities) t.life -= dt;
    w.entities = w.entities.filter((t) => t.life > 0);
    for (const p of w.players.filter((p) => p.alive)) {
      for (const gem of w.items)
        if (dist(p, gem) < 42) {
          p.score++;
          Object.assign(gem, scatter(w));
        }
      if (
        w.t - p.hit > 1 &&
        w.entities.some((t) => t.owner !== p.id && dist(p, t) < 30)
      ) {
        p.score = Math.max(0, p.score - 1);
        p.hit = w.t;
      }
    }
    if (w.t >= w.nextItem) {
      w.nextItem = w.t + 0.22;
      for (const p of w.players.filter(
        (p) => p.alive && Math.hypot(p.vx, p.vy) > 40,
      ))
        w.entities.push(
          entity("tail", p.x, p.y, 14, 1.3 + Math.min(2, p.score * 0.25), p.id),
        );
    }
  },
};
