import { type Module, dist } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import { defaults, entity } from "../../packages/shared/arcade-rules";
export const racing: Module = {
  ...defaults,
  id: "racing",
  title: "Đường đua vỏ sò",
  description:
    "Tay trái đánh lái, tay phải giữ ga hoặc phanh. Qua bốn cổng theo thứ tự để hoàn thành một vòng.",
  action: "GA",
  icon: "1f3ce",
  seconds: 60,
  pad: "steer",
  init(w) {
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      w.entities.push(
        entity("gate", Math.cos(a) * 290, Math.sin(a) * 290, 74, 999),
      );
    }
    w.players.forEach((p, i) => {
      const a = -0.5 - i * 0.13;
      p.x = Math.cos(a) * (i % 2 ? 260 : 324);
      p.y = Math.sin(a) * (i % 2 ? 260 : 324);
      p.fx = -Math.sin(a);
      p.fy = Math.cos(a);
    });
  },
  move(p, i, w, dt) {
    const a = Math.atan2(p.fy, p.fx) + i.x * dt * 2.8;
    p.fx = Math.cos(a);
    p.fy = Math.sin(a);
    const radial = Math.hypot(p.x, p.y);
    const speed =
      (i.y < 0 ? 315 : i.y > 0 ? 45 : 0) *
      (radial < 205 || radial > 370 ? 0.42 : 1);
    p.vx += (p.fx * speed - p.vx) * Math.min(1, dt * 5);
    p.vy += (p.fy * speed - p.vy) * Math.min(1, dt * 5);
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  },
  update(w) {
    fence(w);
    for (const p of w.players.filter((p) => p.alive)) {
      if (dist(p, w.entities[p.score % 4]) < 74) p.score++;
      if (p.score >= 12) w.done = true;
    }
  },
};
