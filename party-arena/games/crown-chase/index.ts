import { dist, type Module } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
export const crown: Module = {
  id: "crown",
  title: "Vương miện chạy trốn",
  description: "Giữ vương miện để tích điểm. Dash chạm người giữ để giành lấy!",
  action: "CƯỚP",
  icon: "1f451",
  min: 2,
  max: 10,
  seconds: 45,
  init(w) {
    w.items = [{ x: 0, y: 0, kind: "crown" }];
  },
  update(w, dt) {
    fence(w);
    const holder = w.players.find((p) => p.id === w.holder);
    if (holder) {
      holder.score += dt;
      const rival = w.players.find(
        (p) =>
          p !== holder &&
          p.dash > 0 &&
          dist(p, holder) < 62 &&
          w.t > w.nextItem,
      );
      if (rival) {
        w.holder = rival.id;
        w.nextItem = w.t + 1;
      }
    } else {
      const first = w.players.find((p) => dist(p, w.items[0]) < 46);
      if (first) {
        w.holder = first.id;
        w.items = [];
        w.nextItem = w.t + 1;
      }
    }
  },
  rank: (p) => Math.floor(p.score * 10),
};
