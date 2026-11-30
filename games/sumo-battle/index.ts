import { type Module } from "../../packages/shared/model";
import { sumoRules as rules } from "./config";
import { contacts, move } from "./physics";

export function islandRadius(t: number) {
  return Math.max(
    rules.minRadius,
    rules.radius -
      Math.max(0, Math.min(rules.fastShrink, t) - rules.earlyShrink) *
        rules.slowShrinkRate -
      Math.max(0, t - rules.fastShrink) * rules.fastShrinkRate,
  );
}
export function shrinkingWarning(t: number) {
  return [rules.earlyShrink, rules.fastShrink].some(
    (at) => t >= at - rules.warningSeconds && t < at,
  );
}
export const sumo: Module = {
  id: "sumo",
  title: "Sumo Battle",
  description:
    "Lao vào đối thủ và hất họ khỏi đảo. Mỗi người trụ lại nhận một điểm.",
  action: "DASH",
  icon: "1f43b",
  min: 2,
  max: 10,
  seconds: rules.seconds,
  playerCollision: false,
  init(w) {
    w.r = rules.radius;
    for (const p of w.players) {
      p.x = p.fx * -rules.spawnRadius;
      p.y = p.fy * -rules.spawnRadius;
    }
  },
  move,
  update(w) {
    w.r = islandRadius(w.t);
    const live = w.players.filter((p) => p.alive);
    contacts(live, w.t);
    for (const p of live) {
      if (Math.hypot(p.x, p.y) <= w.r + rules.playerRadius) continue;
      p.alive = false;
      p.outAt = w.t;
      const author = w.players.find((other) => other.id === p.hitter);
      if (author && w.t - p.lastHit <= rules.creditSeconds) author.ko++;
    }
    if (w.t + 1e-8 >= rules.seconds) {
      w.t = rules.seconds;
      w.done = true;
    }
    if (w.players.filter((p) => p.alive).length <= 1) w.done = true;
    if (w.done) for (const p of w.players) p.score = Number(p.alive);
  },
  rank: (p) => p.score,
};
