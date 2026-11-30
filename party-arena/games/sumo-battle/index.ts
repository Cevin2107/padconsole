import {
  random,
  scatter,
  dist,
  type Module,
  type Item,
} from "../../packages/shared/model";
export const sumo: Module = {
  id: "sumo",
  title: "Sumo Battle",
  description:
    "Lao vào đối thủ và hất họ khỏi đảo. Người trụ lại cuối cùng thắng.",
  action: "DASH",
  icon: "1f43b",
  min: 2,
  max: 10,
  seconds: 90,
  init(w) {
    w.nextItem = 10 + 5 * random(w);
  },
  update(w) {
    w.r = Math.max(110, 410 - Math.max(0, w.t - 20) * 5);
    if (w.t >= w.nextItem) {
      const kinds: Item["kind"][] = ["shield", "speed", "heavy"];
      w.items.push({ ...scatter(w), kind: kinds[Math.floor(random(w) * 3)] });
      w.nextItem = w.t + 10 + random(w) * 5;
    }
    if (w.map === "Miệng núi lửa" && w.t >= w.hazard.at) {
      for (const p of w.players.filter(
        (p) => p.alive && dist(p, w.hazard) < 90,
      )) {
        const a = Math.atan2(p.y - w.hazard.y, p.x - w.hazard.x);
        p.vx += 480 * Math.cos(a);
        p.vy += 480 * Math.sin(a);
        p.hit = w.t;
      }
      w.hazard = { ...scatter(w), at: w.t + 8 };
    }
    for (const p of w.players.filter((p) => p.alive)) {
      w.items = w.items.filter((item) => {
        if (dist(p, item) > 44) return true;
        if (item.kind === "shield") p.shield = true;
        if (item.kind === "speed") p.boost = 4;
        if (item.kind === "heavy") p.heavy = 5;
        return false;
      });
      if (Math.hypot(p.x, p.y) > w.r + 28) {
        p.alive = false;
        p.outAt = w.t;
        const k = w.players.find((v) => v.id === p.hitter);
        if (k && w.t - p.lastHit <= 3) k.ko++;
      }
    }
    w.done = w.players.filter((p) => p.alive).length <= 1;
  },
  rank(p, w) {
    return p.alive ? 1000000 + p.ko : w.t >= w.limit ? p.ko : p.outAt;
  },
};
