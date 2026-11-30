import { type Module, dist } from "../../packages/shared/model";
import { fence } from "../../packages/shared/physics";
import { defaults, entity, walk } from "../../packages/shared/arcade-rules";
export const football: Module = {
  ...defaults,
  id: "football",
  title: "Bóng đá tí hon",
  description:
    "Đội lẻ tấn công khung thành bên phải, đội chẵn tấn công bên trái. Áp sát bóng rồi sút.",
  action: "SÚT",
  icon: "26bd",
  seconds: 60,
  team: true,
  init(w) {
    w.entities.push(entity("ball", 0, 0, 19, 999));
    w.players.forEach((p, i) => {
      p.x = i % 2 ? 145 : -145;
      p.y =
        (Math.floor(i / 2) - (Math.ceil(w.players.length / 2) - 1) / 2) * 85;
    });
  },
  move(p, i, w, dt) {
    walk(p, i, w, dt);
    const b = w.entities[0],
      d = dist(p, b);
    if (d < 54) {
      const a = Math.atan2(b.y - p.y, b.x - p.x);
      const speed = i.action && !p.cool ? 690 : 150;
      if (speed > 150) p.cool = 0.45;
      b.vx = Math.cos(a) * speed;
      b.vy = Math.sin(a) * speed;
      b.x = p.x + Math.cos(a) * 49;
      b.y = p.y + Math.sin(a) * 49;
    }
  },
  update(w, dt) {
    fence(w);
    const b = w.entities[0];
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vx *= Math.exp(-dt * 0.6);
    b.vy *= Math.exp(-dt * 0.6);
    if (Math.abs(b.x) > 365 && Math.abs(b.y) < 94) {
      const team = b.x > 0 ? 0 : 1;
      w.players.forEach((p, i) => {
        if (i % 2 === team) p.score++;
      });
      Object.assign(b, { x: 0, y: 0, vx: 0, vy: 0 });
    } else if (Math.hypot(b.x, b.y) > 390) {
      const a = Math.atan2(b.y, b.x),
        nx = Math.cos(a),
        ny = Math.sin(a),
        v = b.vx * nx + b.vy * ny;
      b.x = nx * 390;
      b.y = ny * 390;
      if (v > 0) {
        b.vx -= 1.8 * v * nx;
        b.vy -= 1.8 * v * ny;
      }
    }
  },
};
