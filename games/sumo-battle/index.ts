import { random, type Module, type World } from "../../packages/shared/model";
import { eruption, sumoRules as rules } from "./config";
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
function placeVent(w: World, at: number) {
  const angle = random(w) * Math.PI * 2;
  const distance =
    Math.sqrt(random(w)) * Math.max(0, islandRadius(at) - eruption.radius - 30);
  w.hazard = {
    x: Math.cos(angle) * distance,
    y: Math.sin(angle) * distance,
    at,
  };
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
    if (w.map === "Miệng núi lửa") placeVent(w, eruption.first);
    for (const p of w.players) {
      p.x = p.fx * -rules.spawnRadius;
      p.y = p.fy * -rules.spawnRadius;
    }
  },
  move,
  update(w, dt) {
    w.r = islandRadius(w.t);
    const live = w.players.filter((p) => p.alive);
    contacts(live, w.t);
    if (w.map === "Miệng núi lửa") {
      const { at, x, y } = w.hazard;
      if (w.t >= at && w.t - dt < at) {
        for (const p of live) {
          const dx = p.x - x,
            dy = p.y - y;
          const distance = Math.hypot(dx, dy);
          if (distance > eruption.radius) continue;
          const force =
            eruption.impulse * (1 - (0.5 * distance) / eruption.radius);
          p.vx += (distance ? dx / distance : p.fx) * force;
          p.vy += (distance ? dy / distance : p.fy) * force;
          p.dash = 0;
        }
      }
      if (w.t >= at + eruption.active) placeVent(w, at + eruption.interval);
    }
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
