import {
  type World,
  type Body,
  type Seat,
  type MapName,
  type Input,
  type Module,
  neutral,
} from "./model";
export function newWorld(
  seats: Seat[],
  map: MapName,
  seed: number,
  game: Module,
): World {
  const players = seats.map((p, i) => {
    const a = (2 * Math.PI * i) / seats.length;
    return {
      ...p,
      x: 245 * Math.cos(a),
      y: 245 * Math.sin(a),
      fx: -Math.cos(a),
      fy: -Math.sin(a),
      vx: 0,
      vy: 0,
      alive: true,
      outAt: -1,
      ko: 0,
      lastHit: -10,
      hitter: -1,
      dash: 0,
      cool: 0,
      shield: false,
      heavy: 0,
      boost: 0,
      score: 0,
      hit: -10,
    };
  });
  const w: World = {
    players,
    map,
    seed,
    t: 0,
    r: 410,
    items: [],
    entities: [],
    nextItem: 12,
    hazard: { x: 0, y: 0, at: 12 },
    holder: -1,
    done: false,
    limit: game.seconds,
  };
  game.init(w);
  return w;
}
export function move(p: Body, input: Input, w: World, dt: number) {
  for (const k of ["cool", "dash", "heavy", "boost"] as const)
    p[k] = Math.max(0, p[k] - dt);
  const len = Math.hypot(input.x, input.y),
    x = input.x / Math.max(1, len),
    y = input.y / Math.max(1, len);
  if (len > 0.08 && p.dash === 0) {
    p.fx = input.x / len;
    p.fy = input.y / len;
  }
  if (input.action && p.cool === 0) {
    p.dash = 0.18;
    p.cool = 2.5;
  }
  if (p.dash > 0) {
    p.vx = 650 * p.fx;
    p.vy = 650 * p.fy;
  } else {
    const k = 1 - Math.exp(-dt * (w.map === "Sông băng" ? 2.2 : 7));
    const speed = 230 * (p.boost > 0 ? 1.3 : 1);
    p.vx += (x * speed - p.vx) * k;
    p.vy += (y * speed - p.vy) * k;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}
function collide(a: Body, b: Body, w: World) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy);
  if (d >= 56) return;
  const nx = d ? dx / d : 1,
    ny = d ? dy / d : 0;
  const ma = a.heavy > 0 ? 2 : 1,
    mb = b.heavy > 0 ? 2 : 1;
  const correction = ((56 - d) * 0.85) / (ma + mb);
  a.x -= nx * correction * mb;
  a.y -= ny * correction * mb;
  b.x += nx * correction * ma;
  b.y += ny * correction * ma;
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return;
  const impulse =
    Math.min(950, rel * (a.dash || b.dash ? 2.15 : 1.4)) / (1 / ma + 1 / mb);
  function push(p: Body, other: Body, f: number) {
    if (Math.abs(f) > 100) {
      p.hit = w.t;
      if (p.shield) {
        p.shield = false;
        return;
      }
      p.lastHit = w.t;
      p.hitter = other.id;
    }
    p.vx += nx * f;
    p.vy += ny * f;
  }
  push(a, b, -impulse / ma);
  push(b, a, impulse / mb);
}
export function tick(
  w: World,
  game: Module,
  inputs: Map<number, Input>,
  dt = 1 / 60,
) {
  if (w.done) return;
  w.t += dt;
  const live = w.players.filter((p) => p.alive);
  for (const p of live) {
    const i = inputs.get(p.id) ?? neutral();
    if (i.sample !== undefined) p.sample = i.sample;
    (game.move ?? move)(p, i, w, dt);
  }
  if (game.playerCollision !== false)
    for (let pass = 0; pass < 4; pass++)
      for (let i = 0; i < live.length; i++)
        for (let j = i + 1; j < live.length; j++) collide(live[i], live[j], w);
  game.update(w, dt);
  if (w.t >= w.limit) w.done = true;
}
export function fence(w: World) {
  for (const p of w.players) {
    const d = Math.hypot(p.x, p.y);
    if (d > w.r - 28) {
      p.x *= (w.r - 28) / d;
      p.y *= (w.r - 28) / d;
    }
  }
}
