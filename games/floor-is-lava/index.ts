import {
  type Module,
  scatter,
  dist,
  type World,
} from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import { defaults, entity } from "../../packages/shared/arcade-rules";
function safe(w: World) {
  w.entities = Array.from(
    { length: Math.ceil(w.players.length / 3) + 1 },
    () => {
      const p = scatter(w, 0.72 * w.r);
      return entity("safe", p.x, p.y, 100, 999);
    },
  );
}
export const lava: Module = {
  ...defaults,
  id: "lava",
  title: "Sàn dung nham",
  description:
    "Chạy vào vùng đá sáng trước mỗi lần dung nham dâng. Mất hai mạng sẽ bị loại.",
  action: "LƯỚT",
  icon: "1f30b",
  seconds: 60,
  init(w) {
    w.nextItem = 5;
    for (const p of w.players) p.score = 2;
    safe(w);
  },
  update(w) {
    fence(w);
    if (w.t >= w.nextItem) {
      for (const p of w.players.filter((p) => p.alive)) {
        if (!w.entities.some((z) => dist(z, p) < z.r)) {
          p.score--;
          p.hit = w.t;
          if (!p.score) {
            p.alive = false;
            p.outAt = w.t;
          }
        }
      }
      w.nextItem = w.t + Math.max(2.5, 5 - w.t * 0.04);
      safe(w);
      w.done = w.players.filter((p) => p.alive).length <= 1;
    }
  },
  rank: (p, w) => (p.alive ? 1000 + p.score : p.outAt),
};
