import { type Module, scatter, dist } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import {
  defaults,
  walk,
  shot,
  advanceShots,
} from "../../packages/shared/arcade-rules";
export const dodge: Module = {
  ...defaults,
  id: "dodge",
  title: "Bóng né thủy triều",
  description:
    "Nhặt bóng vàng ở giữa sân rồi ném theo hướng nhìn. Bóng bật mép sân một lần.",
  action: "NÉM",
  icon: "1f3d0",
  seconds: 45,
  init(w) {
    w.items = Array.from({ length: 3 }, () => ({ ...scatter(w), kind: "gem" }));
  },
  move(p, i, w, dt) {
    walk(p, i, w, dt);
    if (i.action && !p.cool && p.shield) {
      shot(w, p, "dodge", 490);
      p.shield = false;
      p.cool = 0.3;
    }
  },
  update(w, dt) {
    fence(w);
    for (const p of w.players.filter((p) => p.alive && !p.shield)) {
      const gem = w.items.find((g) => dist(p, g) < 42);
      if (gem) {
        p.shield = true;
        Object.assign(gem, scatter(w));
      }
    }
    advanceShots(w, dt);
  },
};
