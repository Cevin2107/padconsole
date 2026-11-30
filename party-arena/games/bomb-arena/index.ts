import { type Module, dist } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import {
  defaults,
  entity,
  walk,
  credit,
} from "../../packages/shared/arcade-rules";
export const bomb: Module = {
  ...defaults,
  id: "bomb",
  title: "Bom bong bóng",
  description:
    "Đặt bom rồi rời khỏi vòng báo hiệu. Mỗi đối thủ bị sóng nổ chạm đem về một điểm.",
  action: "ĐẶT BOM",
  icon: "1f4a3",
  seconds: 45,
  move(p, i, w, dt) {
    walk(p, i, w, dt);
    if (i.action && !p.cool) {
      w.entities.push(entity("bomb", p.x, p.y, 96, 1.8, p.id));
      p.cool = 2.4;
    }
  },
  update(w, dt) {
    fence(w);
    for (const b of w.entities) {
      b.life -= dt;
      if (b.kind === "bomb" && b.life <= 0) {
        for (const p of w.players.filter((p) => p.alive && dist(p, b) < b.r)) {
          p.hit = w.t;
          const a = Math.atan2(p.y - b.y, p.x - b.x);
          p.vx += 430 * Math.cos(a);
          p.vy += 430 * Math.sin(a);
          if (p.id !== b.owner) credit(w, b.owner);
        }
        b.kind = "blast";
        b.life = 0.25;
      }
    }
    w.entities = w.entities.filter((b) => b.life > 0);
  },
};
