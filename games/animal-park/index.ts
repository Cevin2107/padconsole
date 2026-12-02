import { neutral, type Body, type Input, type Module, type World } from "../../packages/shared/model";
import { meadow, parkLevel, type ParkLevel, type Platform } from "./levels";

const halfWidth = 19, height = 44;
const gravity = 1450, jumpSpeed = 515;
type Runner = { support: number; coyote: number; buffer: number; held: boolean; input: Input; inDoor: boolean; ping: number };
export type ParkState = {
  index: number; level: ParkLevel; entered: number; tries: number; totalTries: number; cleared: number;
  transition?: { kind: "clear" | "retry"; until: number }; waiting: boolean; runners: Record<number, Runner>;
  keys: { x: number; y: number; owner?: number }[]; door: boolean; gateOpen: boolean; onPlate: number;
  boxX?: number; boxY?: number; event?: { kind: "key" | "clear" | "retry" | "gate" | "jump"; at: number }; best: Record<number, number>;
};
export function setupPark(w: World, index = 0, previous?: ParkState, retry = false) {
  const level = parkLevel(index, w.players.length);
  w.park = {
    index, level, entered: w.t, tries: retry ? previous!.tries + 1 : 1, totalTries: (previous?.totalTries ?? 0) + 1,
    cleared: previous?.cleared ?? 0, waiting: false, runners: {}, keys: level.keys.map(([x, y]) => ({ x, y })),
    door: false, gateOpen: false, onPlate: 0, boxX: level.box?.x, boxY: level.box?.y, best: previous?.best ?? {},
  };
  w.players.forEach((p, i) => {
    p.x = 104 + 47 * (i % 8); p.y = 705 - Math.floor(i / 8) * height; p.vx = p.vy = 0; p.fx = 1;
    w.park!.runners[p.id] = { support: -1, coyote: 0, buffer: 0, held: false, input: neutral(), inDoor: false, ping: -10 };
  });
}
export function slabs(s: ParkState, time: number): Platform[] {
  return s.level.platforms.map(p => p.travel ? { ...p, x: p.x + p.travel * (.5 - .5 * Math.cos((time - s.entered) * 1.35)) } : p);
}
const overlaps = (x: number, start: number, width: number) => x + halfWidth > start && x - halfWidth < start + width;
function event(s: ParkState, w: World, kind: NonNullable<ParkState["event"]>["kind"]) { s.event = { kind, at: w.t }; }
function pushBox(w: World, s: ParkState, dt: number) {
  if (!s.level.box || s.boxX === undefined || s.boxY === undefined) return;
  const touching = w.players.filter(p => Math.abs(p.y - s.boxY!) < 39 && Math.abs(p.x - s.boxX!) < 65);
  const force = touching.reduce((total, p) => {
    const direction = Math.sign(s.boxX! - p.x);
    return total + (Math.sign(s.runners[p.id].input.x) === direction ? direction : 0);
  }, 0);
  if (Math.abs(force) >= s.level.box.need) s.boxX = Math.max(350, Math.min(925, s.boxX + Math.sign(force) * 125 * dt));
}
export function updatePark(w: World, dt: number) {
  const s = w.park!;
  s.waiting = w.players.some(p => !p.online);
  if (s.waiting) { s.entered += dt; if (s.transition) s.transition.until += dt; return; }
  if (s.transition) {
    if (w.t < s.transition.until) return;
    if (s.transition.kind === "retry") setupPark(w, s.index, s, true);
    else if (s.index + 1 < meadow.length) setupPark(w, s.index + 1, s);
    else w.done = true;
    return;
  }
  const floors = slabs(s, w.t), before = slabs(s, w.t - dt);
  pushBox(w, s, dt);
  const ordered = [...w.players].sort((a, b) => b.y - a.y);
  const delta = new Map<number, number>();
  for (const p of ordered) {
    const runner = s.runners[p.id], input = runner.input, oldX = p.x, oldY = p.y;
    if (input.sprint && w.t - runner.ping > 2.2) runner.ping = w.t;
    const parent = runner.support >= 0 ? ordered.find(q => q.id === runner.support) : undefined;
    if (parent) p.x += delta.get(parent.id) ?? 0;
    if (runner.support < -1) {
      const i = -runner.support - 2;
      if (floors[i] && before[i]) p.x += floors[i].x - before[i].x;
    }
    if (input.action && !runner.held) runner.buffer = w.t + .12;
    if (!input.shoot && runner.held && p.vy < -210) p.vy = -210;
    runner.held = !!input.shoot;
    const x = Math.sign(input.x);
    if (x) p.fx = x;
    p.vx += (x * 275 - p.vx) * Math.min(1, dt * (x ? 17 : 23));
    if (runner.buffer >= w.t && runner.coyote >= w.t) {
      p.vy = -jumpSpeed; runner.buffer = runner.coyote = -1;
      runner.support = -1;
      event(s, w, "jump");
    }
    p.x = Math.max(54, Math.min(1538, p.x + p.vx * dt));
    if (s.level.plate && !s.gateOpen && p.y > 492) {
      const gate = s.level.plate.gate;
      if (oldX <= gate && p.x > gate - halfWidth) p.x = gate - halfWidth;
      if (oldX >= gate && p.x < gate + halfWidth) p.x = gate + halfWidth;
    }
    if (s.boxX !== undefined && s.boxY !== undefined && p.y > s.boxY - 61) {
      const side = oldX < s.boxX ? -1 : 1;
      if (Math.abs(p.x - s.boxX) < 57) p.x = s.boxX + side * 57;
    }
    p.vy += gravity * dt;
    p.y += p.vy * dt;
    runner.support = -1;
    if (p.vy >= 0) {
      let floor = Infinity, support = -1;
      const consider = (y: number, candidate: number) => {
        if (oldY <= y + 7 && p.y >= y && y < floor) { floor = y; support = candidate; }
      };
      floors.forEach((f, i) => { if (overlaps(p.x, f.x, f.w)) consider(f.y, -2 - i); });
      if (s.boxX !== undefined && s.boxY !== undefined && Math.abs(p.x - s.boxX) < 55) consider(s.boxY - 61, -1);
      for (const q of ordered) if (q !== p && q.y > oldY + height / 2 && Math.abs(p.x - q.x) < halfWidth * 2 - 5)
        consider(q.y - height, q.id);
      if (floor !== Infinity) {
        p.y = floor; p.vy = 0; runner.coyote = w.t + .1; runner.support = support;
      }
    }
    delta.set(p.id, p.x - oldX);
  }
  if (s.level.rope) for (let pass = 0; pass < 5; pass++) for (let i = 1; i < w.players.length; i++) {
    const a = w.players[i - 1], b = w.players[i];
    const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
    if (distance <= s.level.rope) continue;
    const shift = (distance - s.level.rope) * .48 / distance;
    a.x += dx * shift; b.x -= dx * shift;
    if (dy > 0 || s.runners[a.id].support === -1) a.y += dy * shift;
    if (dy < 0 || s.runners[b.id].support === -1) b.y -= dy * shift;
  }
  const plate = s.level.plate;
  if (plate) {
    s.onPlate = w.players.filter(p => Math.abs(p.y - plate.y) < 10 && p.x >= plate.x && p.x <= plate.x + plate.w).length;
    if (!s.gateOpen && s.onPlate >= plate.need) { s.gateOpen = true; event(s, w, "gate"); }
  }
  for (const p of w.players) for (const key of s.keys) {
    if (key.owner === undefined && Math.hypot(p.x - key.x, p.y - 31 - key.y) < 30) { key.owner = p.id; event(s, w, "key"); }
  }
  s.door = s.keys.every(k => k.owner !== undefined) && (!plate || s.gateOpen);
  if (w.players.some(p => p.y > 880) || w.t - s.entered >= 180) {
    s.transition = { kind: "retry", until: w.t + 1.05 };
    event(s, w, "retry");
    return;
  }
  const [exit, y] = s.level.exit;
  for (const p of w.players) s.runners[p.id].inDoor = s.door && Math.abs(p.x - exit) < 74 && Math.abs(p.y - y) < 40;
  if (w.players.every(p => s.runners[p.id].inDoor)) {
    s.cleared++;
    s.best[s.index] = Math.min(s.best[s.index] ?? Infinity, w.t - s.entered);
    s.transition = { kind: "clear", until: w.t + 4 };
    event(s, w, "clear");
  }
}
export function parkHud(w: World, id: number) {
  const s = w.park!;
  return { index: s.index, key: s.keys.some(k => k.owner === id), rope: !!s.level.rope, arrived: s.runners[id].inDoor, waiting: s.waiting, transition: s.transition?.kind };
}
export type ParkHud = ReturnType<typeof parkHud>;
export const animalPark: Module = {
  id: "animal-park", title: "Animal Park", icon: "1f33b", description: "Cùng nhảy, xếp chồng và đưa cả đội qua cổng.", action: "NHẢY", min: 2, max: 8, seconds: 1080,
  playerCollision: false, init: setupPark, move: (p: Body, input, w) => { w.park!.runners[p.id].input = input; }, update: updatePark,
  rank: (_p, w) => w.park!.cleared,
};

