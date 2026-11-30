import {
  dist,
  type World,
  type Body,
  type Input,
  type Entity,
  type Module,
} from "./model";
import { move } from "./physics";
export const defaults = {
  min: 2,
  max: 10,
  init: (_w: World) => {},
  rank: (p: Body) => p.score,
} satisfies Partial<Module>;
export function entity(
  kind: string,
  x: number,
  y: number,
  r: number,
  life: number,
  owner = -1,
): Entity {
  return { kind, x, y, r, life, owner, vx: 0, vy: 0 };
}
export function walk(p: Body, i: Input, w: World, dt: number) {
  move(p, { ...i, action: false }, w, dt);
}
export function credit(w: World, id: number) {
  const p = w.players.find((p) => p.id === id);
  if (p) p.score++;
}
export function shot(w: World, p: Body, kind: string, speed: number) {
  const b = entity(kind, p.x + p.fx * 34, p.y + p.fy * 34, 10, 2, p.id);
  b.vx = p.fx * speed;
  b.vy = p.fy * speed;
  w.entities.push(b);
}
export function advanceShots(w: World, dt: number) {
  for (const b of w.entities) {
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.life -= dt;
    const d = Math.hypot(b.x, b.y);
    if (d > 401 && b.kind === "dodge") {
      const nx = b.x / d,
        ny = b.y / d,
        k = b.vx * nx + b.vy * ny;
      b.vx -= 2 * k * nx;
      b.vy -= 2 * k * ny;
      b.kind = "ricochet";
    } else if (d > 414) b.life = 0;
    const p = w.players.find(
      (p) => p.alive && p.id !== b.owner && dist(p, b) < 37,
    );
    if (p && b.life > 0) {
      b.life = 0;
      p.hit = w.t;
      p.vx += b.vx * 0.45;
      p.vy += b.vy * 0.45;
      credit(w, b.owner);
    }
  }
  w.entities = w.entities.filter((b) => b.life > 0);
}
