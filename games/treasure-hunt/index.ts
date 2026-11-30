import { dist, scatter, type Module } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
export const treasure: Module = {
  id: "treasure",
  title: "Vịnh ngọc",
  description:
    "Nhặt ngọc trước đối thủ. Đọc hướng di chuyển và lao đến viên tiếp theo.",
  action: "LƯỚT",
  icon: "1f48e",
  min: 2,
  max: 10,
  seconds: 40,
  init(w) {
    w.items = Array.from({ length: w.players.length + 3 }, () => ({
      ...scatter(w),
      kind: "gem",
    }));
  },
  update(w) {
    fence(w);
    for (const item of w.items) {
      const p = w.players.find((p) => dist(p, item) < 39);
      if (p) {
        p.score++;
        Object.assign(item, scatter(w));
      }
    }
  },
  rank: (p) => p.score,
};
