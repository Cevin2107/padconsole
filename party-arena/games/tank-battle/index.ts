import { type Module } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import {
  defaults,
  walk,
  shot,
  advanceShots,
} from "../../packages/shared/arcade-rules";
export const tank: Module = {
  ...defaults,
  id: "tank",
  title: "Xe tăng sơn",
  description:
    "Lái xe, ngắm theo hướng di chuyển và bắn đạn sơn. Bắn trúng đối thủ được một điểm.",
  action: "BẮN SƠN",
  icon: "1f3af",
  seconds: 50,
  move(p, i, w, dt) {
    walk(p, i, w, dt);
    if (i.action && !p.cool) {
      shot(w, p, "paint", 540);
      p.cool = 0.65;
    }
  },
  update(w, dt) {
    fence(w);
    advanceShots(w, dt);
  },
};
