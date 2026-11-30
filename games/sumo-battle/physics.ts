import type { Body, Input, World } from "../../packages/shared/model";
import { sumoRules as rules } from "./config";

export function move(p: Body, input: Input, w: World, dt: number) {
  if (!p.online) {
    p.vx = p.vy = p.dash = 0;
    return;
  }
  p.cool = Math.max(0, p.cool - dt);
  if (p.cool < 1e-8) p.cool = 0;
  const length = Math.hypot(input.x, input.y);
  const norm = Math.max(1, length);
  if (length > 0.075 && !p.dash) {
    p.fx = input.x / length;
    p.fy = input.y / length;
  }
  if (input.action && !p.cool) {
    p.dash = rules.dashSeconds;
    p.cool = rules.dashCooldown;
    p.vx = p.fx * rules.dashSpeed;
    p.vy = p.fy * rules.dashSpeed;
  }
  if (p.dash > 0) {
    p.dash = Math.max(0, p.dash - dt);
    if (p.dash < 1e-8) p.dash = 0;
  } else {
    const tx = (rules.speed * input.x) / norm,
      ty = (rules.speed * input.y) / norm;
    const dx = tx - p.vx,
      dy = ty - p.vy;
    const rate =
      length > 0.075
        ? rules.acceleration
        : w.map === "Sông băng"
          ? rules.iceFriction
          : rules.friction;
    const ratio = Math.min(1, (rate * dt) / (Math.hypot(dx, dy) || 1));
    p.vx += dx * ratio;
    p.vy += dy * ratio;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}
export function contacts(live: Body[], time: number) {
  const diameter = 2 * rules.playerRadius;
  // Jacobi corrections use the same snapshot for every pair in each pass.
  const changes = live.map(() => ({
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    strongest: 0,
    source: -1,
  }));
  for (let pass = 0; pass < rules.solverPasses; pass++) {
    let overlap = false;
    for (const c of changes) c.x = c.y = 0;
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i],
          b = live[j],
          dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy);
        if (d >= diameter - rules.solverSlop) continue;
        overlap = true;
        const rvx = a.vx - b.vx,
          rvy = a.vy - b.vy,
          relLength = Math.hypot(rvx, rvy);
        const nx = d ? dx / d : relLength ? rvx / relLength : 1;
        const ny = d ? dy / d : relLength ? rvy / relLength : 0;
        const ca = changes[i],
          cb = changes[j];
        const push = (diameter - d) * 0.5 * rules.solverRelaxation;
        ca.x -= nx * push;
        ca.y -= ny * push;
        cb.x += nx * push;
        cb.y += ny * push;
        if (pass !== 0) continue;
        const approach = rvx * nx + rvy * ny;
        if (approach <= 0) continue;
        const boost =
          a.dash || b.dash ? rules.dashRestitution : rules.restitution;
        const impulse = (approach * (1 + boost)) / (2 / rules.mass);
        for (const [c, sign, other] of [
          [ca, -1, b],
          [cb, 1, a],
        ] as const) {
          c.vx += (sign * nx * impulse) / rules.mass;
          c.vy += (sign * ny * impulse) / rules.mass;
          if (impulse > c.strongest + 1e-7) {
            c.strongest = impulse;
            c.source = other.id;
          } else if (Math.abs(impulse - c.strongest) < 1e-7) c.source = -1;
        }
      }
    if (!overlap) break;
    live.forEach((p, i) => {
      p.x += changes[i].x;
      p.y += changes[i].y;
    });
  }
  live.forEach((p, i) => {
    const c = changes[i];
    p.vx += c.vx;
    p.vy += c.vy;
    const scale = Math.max(1, Math.hypot(p.vx, p.vy) / rules.maxSpeed);
    p.vx /= scale;
    p.vy /= scale;
    if (c.strongest >= rules.impactThreshold) {
      p.hit = p.lastHit = time;
      p.hitter = c.source;
      p.dash = 0;
    }
  });
}
