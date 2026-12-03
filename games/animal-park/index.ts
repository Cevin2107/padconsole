import { neutral, type Body, type Input, type Module, type World } from "../../packages/shared/model";
import { parkWorld, parkLevel, type ParkLevel, type ParkWorldId, type Platform } from "./levels";

const halfWidth = 19, height = 44;
const gravity = 1450, jumpSpeed = 515;
type Runner = { support: number; coyote: number; buffer: number; held: boolean; input: Input; inDoor: boolean; ping: number; rides: number; boarding: number };
export type ParkState = {
  world: ParkWorldId; signals: Record<string, boolean>; padLoads: Record<string, number>; cargo: Record<string, number>;
  liftClock: Record<number, number>; liftLoads: Record<number, number>; liftReadyAt: Record<number, number>;
  index: number; level: ParkLevel; entered: number; tries: number; totalTries: number; cleared: number;
  transition?: { kind: "clear" | "retry"; until: number }; waiting: boolean; runners: Record<number, Runner>;
  keys: { x: number; y: number; owner?: number }[]; door: boolean; gateOpen: boolean; onPlate: number;
  boxX?: number; boxY?: number; event?: { kind: "key" | "clear" | "retry" | "gate" | "jump"; at: number }; best: Record<number, number>;
};
export function setupPark(w: World, index = 0, previous?: ParkState, retry = false, world: ParkWorldId = previous?.world ?? "meadow") {
  const level = parkLevel(index, w.players.length, world);
  w.park = {
    world, signals: {}, padLoads: {}, cargo: Object.fromEntries((level.cargo ?? []).map(c => [c.id, c.x])), liftClock: {}, liftLoads: {}, liftReadyAt: {},
    index, level, entered: w.t, tries: retry ? previous!.tries + 1 : 1, totalTries: (previous?.totalTries ?? 0) + 1,
    cleared: previous?.cleared ?? 0, waiting: false, runners: {}, keys: level.keys.map(([x, y]) => ({ x, y })),
    door: false, gateOpen: false, onPlate: 0, boxX: level.box?.x, boxY: level.box?.y, best: previous?.best ?? {},
  };
  w.players.forEach((p, i) => {
    const split = level.secondSpawn ? Math.ceil(w.players.length / 2) : w.players.length;
    const start = i < split ? level.spawn : level.secondSpawn;
    p.x = (start?.x ?? 104) + (start?.spacing ?? 47) * ((i < split ? i : i - split) % 8);
    p.y = (start?.y ?? 705) - Math.floor(i / 8) * height; p.vx = p.vy = 0; p.fx = 1;
    w.park!.runners[p.id] = { support: -1, coyote: 0, buffer: 0, held: false, input: neutral(), inDoor: false, ping: -10, rides: 0, boarding: -1 };
  });
}
export function slabs(s: ParkState, time: number): Platform[] {
  return s.level.platforms.map((p, index) => {
    const moving = p.riders ? s.liftClock[index] ?? 0 : (time - s.entered) * 1.35;
    const motion = .5 - .5 * Math.cos(moving);
    const x = p.x + (p.travel ?? 0) * motion, y = p.y - (p.rise ?? 0) * motion;
    const disabled = !!p.signal && !s.signals[p.signal] &&
      !s.level.switches?.some(pad => pad.requires === p.signal && pad.latch && s.signals[pad.id]);
    return { ...p, x, y, disabled };
  });
}
export function parkTraffic(s: ParkState, time: number) {
  return (s.level.traffic ?? []).map(car => {
    const safe = !!car.stop && (s.signals[car.stop] ||
      s.level.switches?.some(pad => pad.requires === car.stop && pad.latch && s.signals[pad.id]));
    const phase = (time - s.entered) * car.speed;
    return { ...car, safe, at: car.x + (safe ? -.5 : .5 * Math.sin(phase)) * car.span };
  });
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
function pushCargo(w: World, s: ParkState, dt: number) {
  for (const crate of s.level.cargo ?? []) {
    const x = s.cargo[crate.id];
    const force = w.players.reduce((sum, p) => {
      const side = Math.sign(x - p.x);
      return Math.abs(p.y - crate.y) < 30 && Math.abs(p.x - x) < 67 &&
        Math.sign(s.runners[p.id].input.x) === side ? sum + side : sum;
    }, 0);
    if (Math.abs(force) >= crate.need) s.cargo[crate.id] = Math.max(crate.min, Math.min(crate.max, x + Math.sign(force) * 138 * dt));
  }
}
function updateSwitches(w: World, s: ParkState) {
  const was = s.signals;
  s.signals = {};
  for (const pad of s.level.switches ?? []) {
    const load = pad.cargo ? Number(s.cargo[pad.cargo] >= pad.x && s.cargo[pad.cargo] <= pad.x + pad.width)
      : w.players.filter(p => Math.abs(p.y - pad.y) < 10 && p.x >= pad.x && p.x <= pad.x + pad.width).length;
    s.padLoads[pad.id] = load;
    s.signals[pad.id] = !!(pad.latch && was[pad.id]) || (load >= pad.need && (!pad.requires || s.signals[pad.requires]));
    if (s.signals[pad.id] && !was[pad.id]) event(s, w, "gate");
  }
}
function supportPlatform(s: ParkState, player: Body) {
  let support = s.runners[player.id].support;
  const visited = new Set<number>();
  while (support >= 0 && !visited.has(support)) {
    visited.add(support);
    support = s.runners[support]?.support ?? -1;
  }
  return support < -1 ? -2 - support : -1;
}

function solveRope(w: World, s: ParkState, floors: Platform[]) {
  const length = s.level.rope!;
  function moveX(p: Body, dx: number) {
    let x = Math.max(54, Math.min(1538, p.x + dx));
    const gate = s.level.plate;
    if (gate && !s.gateOpen && p.y > 492) x = stopAt(p.x, x, gate.gate, halfWidth);
    for (const barrier of s.level.gates ?? []) {
      if (p.y > barrier.top && p.y - height < barrier.bottom && !barrier.signals.some(id => s.signals[id]))
        x = stopAt(p.x, x, barrier.x, halfWidth);
    }
    for (const crate of s.level.cargo ?? []) {
      if (p.y > crate.y - 61 && p.y - height < crate.y) x = stopAt(p.x, x, s.cargo[crate.id], 56);
    }
    if (s.boxX !== undefined && s.boxY !== undefined && p.y > s.boxY - 61) x = stopAt(p.x, x, s.boxX, 57);
    p.x = x;
  }
  function moveY(p: Body, dy: number) {
    const next = p.y + dy;
    const landing = dy > 0 ? floors.find(f => !f.disabled && p.y <= f.y && next >= f.y &&
      overlaps(p.x, f.x, f.w)) : undefined;
    p.y = landing?.y ?? next;
  }
  for (let pass = 0; pass < 14; pass++) for (let j = 1; j < w.players.length; j++) {
    const i = pass % 2 ? w.players.length - j : j;
    const a = w.players[i - 1], b = w.players[i];
    const dx = b.x - a.x, dy = b.y - a.y, distance = Math.hypot(dx, dy);
    if (distance < length - .1) continue;
    const nx = dx / distance, ny = dy / distance;
    const groundA = s.runners[a.id].support !== -1, groundB = s.runners[b.id].support !== -1;
    const ax = groundA ? .48 : 1, bx = groundB ? .48 : 1;
    const ay = groundA && ny > 0 ? 0 : 1, by = groundB && ny < 0 ? 0 : 1;
    const mass = nx * nx * (ax + bx) + ny * ny * (ay + by);
    if (!mass) continue;
    const correction = Math.max(0, distance - length) / mass;
    moveX(a, nx * correction * ax); moveX(b, -nx * correction * bx);
    moveY(a, ny * correction * ay); moveY(b, -ny * correction * by);
    const separating = ((b.vx - a.vx) * nx + (b.vy - a.vy) * ny) / mass;
    if (separating <= 0) continue;
    a.vx += nx * separating * ax; b.vx -= nx * separating * bx;
    a.vy += ny * separating * ay; b.vy -= ny * separating * by;
  }
}

function stopAt(before: number, next: number, center: number, radius: number) {
  return before <= center ? Math.min(next, center - radius) : Math.max(next, center + radius);
}
export function updatePark(w: World, dt: number) {
  const s = w.park!;
  s.waiting = w.players.some(p => !p.online);
  if (s.waiting) {
    s.entered += dt;
    w.limit += dt;
    if (s.transition) s.transition.until += dt;
    for (const index of Object.keys(s.liftReadyAt)) s.liftReadyAt[Number(index)] += dt;
    return;
  }
  if (s.transition) {
    if (w.t < s.transition.until) return;
    if (s.transition.kind === "retry") setupPark(w, s.index, s, true);
    else if (s.index + 1 < parkWorld(s.world).levels.length) setupPark(w, s.index + 1, s);
    else w.done = true;
    return;
  }
  const before = slabs(s, w.t - dt);
  s.level.platforms.forEach((platform, i) => {
    if (!platform.riders) return;
    const phase = s.liftClock[i] ?? 0;
    const load = w.players.filter(p => supportPlatform(s, p) === i).length;
    s.liftLoads[i] = load;
    if (load > platform.riders.max || (phase === 0 && load < platform.riders.min)) {
      delete s.liftReadyAt[i];
      return;
    }
    if (phase === 0 && platform.rise && platform.riders.max > platform.riders.min) {
      const readyAt = (s.liftReadyAt[i] ??= w.t + .9);
      if (w.t < readyAt && load < platform.riders.max) return;
    }
    delete s.liftReadyAt[i];
    const next = phase + dt * 1.06;
    s.liftClock[i] = next >= Math.PI * 2 ? 0 : next;
  });
  const floors = slabs(s, w.t);
  pushBox(w, s, dt);
  pushCargo(w, s, dt);
  const ordered = [...w.players].sort((a, b) => b.y - a.y);
  const delta = new Map<number, number>();
  for (const p of ordered) {
    const runner = s.runners[p.id], input = runner.input, oldX = p.x;
    if (input.sprint && w.t - runner.ping > 2.2) runner.ping = w.t;
    const parent = runner.support >= 0 ? ordered.find(q => q.id === runner.support) : undefined;
    if (parent) p.x += delta.get(parent.id) ?? 0;
    if (runner.support < -1) {
      const i = -runner.support - 2;
      if (floors[i] && before[i] && !floors[i].disabled) {
        p.x += floors[i].x - before[i].x;
        p.y += floors[i].y - before[i].y;
      }
    }
    const oldY = p.y;
    if (input.action && !runner.held) runner.buffer = w.t + .12;
    if (!input.shoot && runner.held && p.vy < -210) p.vy = -210;
    runner.held = !!input.shoot;
    const x = Math.sign(input.x);
    if (x) p.fx = x;
    p.vx += (x * 275 - p.vx) * Math.min(1, dt * (x ? 17 : 23));
    if (runner.buffer >= w.t && runner.coyote >= w.t) {
      p.vy = input.shoot ? -jumpSpeed : -325; runner.buffer = runner.coyote = -1;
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
    for (const crate of s.level.cargo ?? []) {
      const cx = s.cargo[crate.id];
      if (p.y > crate.y - 61 && p.y - height < crate.y && Math.abs(p.x - cx) < 56)
        p.x = cx + (oldX < cx ? -56 : 56);
    }
    for (const gate of s.level.gates ?? []) {
      if (gate.signals.some(id => s.signals[id]) || p.y <= gate.top || p.y - height >= gate.bottom) continue;
      if (oldX <= gate.x && p.x > gate.x - halfWidth) p.x = gate.x - halfWidth;
      if (oldX > gate.x && p.x < gate.x + halfWidth) p.x = gate.x + halfWidth;
    }
    p.vy += gravity * dt;
    p.y += p.vy * dt;
    runner.support = -1;
    if (p.vy >= 0) {
      let floor = Infinity, support = -1;
      const consider = (y: number, candidate: number) => {
        if (oldY <= y + 7 && p.y >= y && y < floor) { floor = y; support = candidate; }
      };
      floors.forEach((f, i) => { if (!f.disabled && overlaps(p.x, f.x, f.w)) consider(f.y, -2 - i); });
      for (const crate of s.level.cargo ?? []) if (Math.abs(p.x - s.cargo[crate.id]) < 55) consider(crate.y - 61, -1);
      if (s.boxX !== undefined && s.boxY !== undefined && Math.abs(p.x - s.boxX) < 55) consider(s.boxY - 61, -1);
      for (const q of ordered) if (q !== p && q.y > oldY + height / 2 && Math.abs(p.x - q.x) < halfWidth * 2 - 5)
        consider(q.y - height, q.id);
      if (floor !== Infinity) {
        p.y = floor; p.vy = 0; runner.coyote = w.t + .1; runner.support = support;
      }
    }
    delta.set(p.id, p.x - oldX);
  }
  if (s.level.rope) solveRope(w, s, floors);
  for (const p of w.players) {
    const runner = s.runners[p.id];
    if (runner.boarding !== supportPlatform(s, p)) runner.boarding = -1;
  }
  let requiredRides = 0;
  floors.forEach((deck, i) => {
    if (!deck.requiredRide) return;
    requiredRides |= 1 << i;
    const origin = s.level.platforms[i];
    const target = Math.hypot(origin.travel ?? 0, origin.rise ?? 0);
    if (deck.disabled) return;
    const moved = Math.hypot(deck.x - origin.x, deck.y - origin.y);
    for (const p of w.players) {
      if (supportPlatform(s, p) !== i) continue;
      const runner = s.runners[p.id];
      if (moved <= target * .18) runner.boarding = i;
      if (moved >= target * .8 && runner.boarding === i) runner.rides |= 1 << i;
    }
  });
  const plate = s.level.plate;
  if (plate) {
    s.onPlate = w.players.filter(p => Math.abs(p.y - plate.y) < 10 && p.x >= plate.x && p.x <= plate.x + plate.w).length;
    if (!s.gateOpen && s.onPlate >= plate.need) { s.gateOpen = true; event(s, w, "gate"); }
  }
  if (s.level.switches) updateSwitches(w, s);
  for (const p of w.players) for (const key of s.keys) {
    if (key.owner === undefined && Math.hypot(p.x - key.x, p.y - 31 - key.y) < 30) { key.owner = p.id; event(s, w, "key"); }
  }
  s.door = s.keys.every(k => k.owner !== undefined) && (!plate || s.gateOpen) &&
    (s.level.box?.dock === undefined || Math.abs((s.boxX ?? 0) - s.level.box.dock) <= 25) &&
    w.players.every(p => (s.runners[p.id].rides & requiredRides) === requiredRides) &&
    (s.level.required ?? []).every(id => s.signals[id]);
  const hitTraffic = parkTraffic(s, w.t).some(car => !car.safe && w.players.some(p =>
    Math.abs(p.x - car.at) < 53 && p.y <= car.y + 4 && p.y > car.y - 38));
  if (hitTraffic || w.players.some(p => p.y > 880) || w.t - s.entered >= 180) {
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
  return { world: s.world, index: s.index, key: s.keys.some(k => k.owner === id), rope: !!s.level.rope, arrived: s.runners[id].inDoor, waiting: s.waiting, transition: s.transition?.kind };
}
export type ParkHud = ReturnType<typeof parkHud>;
export const animalPark: Module = {
  id: "animal-park", title: "Animal Park", icon: "animal-park", description: "Cùng nhảy, xếp chồng và đưa cả đội qua cổng.", action: "NHẢY", min: 2, max: 8, seconds: 1080,
  playerCollision: false, init: setupPark, move: (p: Body, input, w) => { w.park!.runners[p.id].input = input; }, update: updatePark,
  rank: (_p, w) => w.park!.cleared,
};

