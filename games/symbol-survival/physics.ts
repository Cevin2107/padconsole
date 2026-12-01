import type { Body, Input, World } from "../../packages/shared/model";
import {
  dashSpeed,
  dashTime,
  fighterDiameter,
  viewY,
  walkSpeed,
} from "./config";
import { supported, tileAt } from "./grid";

export type Fighter = {
  push: number;
  stagger: number;
  guard: number;
  kx: number;
  ky: number;
  dashes: number;
  rounds: number;
  close: number;
  swinging: number;
  struck: number;
  offlineAt?: number;
};

function knock(
  w: World,
  source: Body,
  victim: Body,
  dx: number,
  dy: number,
  speed: number,
) {
  const f = w.symbol!.fighters[victim.id];
  if (f.guard > w.t) return;
  f.kx = dx * speed;
  f.ky = dy * speed;
  f.stagger = w.t + 0.21;
  f.guard = w.t + 0.58;
  f.struck = w.t;
  victim.lastHit = w.t;
  victim.hitter = source.id;
  source.hit = w.t;
}

export function applyMovement(p: Body, input: Input, w: World, dt: number) {
  const s = w.symbol!,
    f = s.fighters[p.id];
  if (s.phase === "standby") return;
  p.cool = Math.max(0, p.cool - dt);
  const controllable = p.online && f.stagger <= w.t;
  const ix = controllable ? input.x : 0,
    iy = controllable ? input.y / viewY : 0;
  const magnitude = Math.hypot(ix, iy);
  if (magnitude > 0.08 && !p.dash) {
    p.fx = ix / magnitude;
    p.fy = iy / magnitude;
  }
  if (controllable && input.kitchenDash && p.cool <= 0) {
    p.dash = dashTime;
    p.cool = 2.5;
    f.dashes++;
  }
  if (controllable && input.kitchenThrow && f.push <= w.t) {
    f.swinging = w.t;
    f.push = w.t + 1.8;
  }
  const response = 1 - Math.exp(-dt * 28);
  const speed = walkSpeed * Math.min(1, magnitude);
  const moving = magnitude > 0.08 && !p.dash;
  p.vx += ((moving ? p.fx * speed : 0) - p.vx) * response;
  p.vy += ((moving ? p.fy * speed : 0) - p.vy) * response;
  const dash = Math.min(p.dash, dt);
  p.x += p.fx * dashSpeed * dash + p.vx * (dt - dash) + f.kx * dt;
  p.y += p.fy * dashSpeed * dash + p.vy * (dt - dash) + f.ky * dt;
  f.kx *= Math.exp(-dt * 7);
  f.ky *= Math.exp(-dt * 7);
  p.dash = Math.max(0, p.dash - dt - 1e-10);
}

export function resolvePlayers(w: World, interactions = true) {
  const s = w.symbol!,
    live = w.players.filter((p) => p.alive);
  if (interactions) {
    for (const a of live) {
      const af = s.fighters[a.id];
      for (const b of live) {
        if (a === b) continue;
        const dx = b.x - a.x,
          dy = b.y - a.y,
          d = Math.hypot(dx, dy);
        const nx = d ? dx / d : a.id < b.id ? 1 : -1,
          ny = d ? dy / d : 0;
        const facing = a.fx * nx + a.fy * ny;
        if (af.swinging === w.t && d < 0.8 && facing >= 0.55)
          knock(w, a, b, nx, ny, 5.3);
        if (a.dash > 0 && d < fighterDiameter && facing > 0.45) {
          knock(w, a, b, nx, ny, 2.65);
          a.dash = 0;
        }
      }
    }
    separate(live);
  }
  for (const p of live) {
    const f = s.fighters[p.id];
    if (p.online) f.offlineAt = undefined;
    else f.offlineAt ??= w.t;
    const timedOut = f.offlineAt !== undefined && w.t - f.offlineAt >= 8;
    if (!timedOut && (p.dash > 0 || supported(tileAt(s, p.x, p.y)))) continue;
    p.alive = false;
    p.outAt = w.t;
    p.dash = 0;
    if (w.t - p.lastHit < 1.2) {
      const source = w.players.find((q) => q.id === p.hitter);
      if (source) source.ko++;
    }
  }
}

// Full ground footprints block walking, Dash and knockback, including crowds.
function separate(players: Body[]) {
  for (let pass = 0; pass < 8; pass++) {
    let overlap = false;
    for (const [i, a] of players.entries()) {
      for (let j = i + 1; j < players.length; j++) {
        const b = players[j],
          dx = b.x - a.x,
          dy = b.y - a.y;
        const distance = Math.hypot(dx, dy);
        if (distance >= fighterDiameter - 0.0001) continue;
        overlap = true;
        const nx = distance ? dx / distance : 1,
          ny = distance ? dy / distance : 0;
        const correction = (fighterDiameter - distance) / 2;
        a.x -= nx * correction;
        a.y -= ny * correction;
        b.x += nx * correction;
        b.y += ny * correction;
        const closing = ((a.vx - b.vx) * nx + (a.vy - b.vy) * ny) / 2;
        if (closing > 0) {
          a.vx -= nx * closing;
          a.vy -= ny * closing;
          b.vx += nx * closing;
          b.vy += ny * closing;
        }
      }
    }
    if (!overlap) break;
  }
}
