import {
  random,
  type Body,
  type Input,
  type Module,
  type World,
} from "../../packages/shared/model";

const goods = [
  { value: 1, mass: 1, width: 0.9, height: 0.85, color: 0xd9894e },
  { value: 3, mass: 2, width: 1.05, height: 0.92, color: 0xa95a35 },
  { value: 4, mass: 2.6, width: 0.96, height: 1.18, color: 0x378caa },
  { value: 5, mass: 1.45, width: 0.95, height: 0.91, color: 0x9ad6fd },
  { value: 8, mass: 2.4, width: 1, height: 1.02, color: 0xffcc47 },
  { value: 10, mass: 4, width: 1.28, height: 1.15, color: 0x6db8a2 },
  { value: 2, mass: 1.65, width: 1, height: 0.95, color: 0xb494ee },
] as const;
export { goods };

export const roundSeconds = 30;
export const width = 15,
  depth = 10;
function warehouseRacks(players: number) {
  if (players >= 8) return [];
  const sides = [-1, 1];
  return sides.flatMap((sign) =>
    (players <= 4 ? sides : [-sign]).map((side) => ({
      x: 10 * sign,
      y: 4.1 * side,
      w: 2.7,
      d: 1.4,
    })),
  );
}

function perimeterBays(players: Body[]) {
  const edgeX = 12.5,
    edgeY = 7.7;
  const slots = [
    [-edgeX, edgeY],
    [edgeX, -edgeY],
    [edgeX, edgeY],
    [-edgeX, -edgeY],
    [-edgeX, 0],
    [edgeX, 0],
    [0, edgeY],
    [0, -edgeY],
    [-edgeX / 2, edgeY],
    [edgeX / 2, -edgeY],
    [edgeX / 2, edgeY],
    [-edgeX / 2, -edgeY],
  ];
  return players.map((p, i) => {
    const [x, y] = slots[i];
    return { id: p.id, x, y, angle: Math.atan2(-y, -x) };
  });
}

export const ground = (x: number, y: number) =>
  Math.abs(x) <= 2.8 && Math.abs(y) < 4
    ? Math.min(0.65, (4 - Math.abs(y)) * 0.65)
    : 0;

export interface Cargo {
  id: number;
  kind: number;
  value: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  tilt: number;
  owner?: number;
  handler?: number;
  on?: number;
  stable: number;
  broken?: boolean;
  delivered?: number;
}
interface Truck {
  angle: number;
  height: number;
  load?: number;
  delivered: number;
  totalDelivered: number;
  totalPoints: number;
  boost: number;
  fling: number;
  hit: number;
  reset: number;
  stuck: number;
  target?: number;
  bed: number;
  lean: number;
}
export interface ForkliftState {
  trucks: Record<number, Truck>;
  bays: { id: number; x: number; y: number; angle: number }[];
  racks: ReturnType<typeof warehouseRacks>;
  cargo: Cargo[];
  next: number;
  serial: number;
  round: number;
  roundEnd: number;
  eliminated: number[];
  lastOut?: { id: number; at: number };
  event?: { id: number; points: number; x: number; y: number; t: number };
}
export type ForkliftHud = {
  score: number;
  rank: number;
  eliminated: boolean;
  delivered: number;
  height: number;
  speed: number;
  mass: number;
  boost: number;
  fling: number;
  stuck: boolean;
  unstable: boolean;
};

const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const angleDiff = (a: number, b: number) =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));
const fork = (p: Body, t: Truck) => ({
  x: p.x + Math.cos(t.angle) * 1.4,
  y: p.y + Math.sin(t.angle) * 1.4,
});
const bottom = (c: Cargo) => goods[c.kind].width * 0.72;
function standing(a: Body, b: Body, s: ForkliftState) {
  const first = s.trucks[a.id],
    second = s.trucks[b.id];
  return (
    second.delivered - first.delivered ||
    b.score - a.score ||
    second.totalDelivered - first.totalDelivered ||
    second.totalPoints - first.totalPoints
  );
}
const supplySites = Array.from({ length: 20 }, (_, i) => ({
  x: ((i % 5) - 2) * 1.95,
  y: (Math.floor(i / 5) - 1.5) * 1.95,
}));
const supplyCount = (drivers: number) => drivers + Math.ceil(drivers / 2);

function freshTruck(angle: number, totalDelivered = 0, totalPoints = 0): Truck {
  return {
    angle,
    height: 0,
    delivered: 0,
    totalDelivered,
    totalPoints,
    boost: 0,
    fling: 0,
    reset: 0,
    stuck: 0,
    hit: -1,
    bed: 0,
    lean: 0,
  };
}

function spawn(w: World) {
  const s = w.forklift!;
  const sites = supplySites.filter(
    (spot) =>
      !s.cargo.some((c) => dist(c, spot) < 1.7) &&
      !w.players.some((p) => p.alive && dist(p, spot) < 1.45),
  );
  if (!sites.length) return;
  const spot = sites[Math.floor(random(w) * sites.length)];
  const table =
    s.roundEnd - w.t <= 8
      ? [2, 3, 4, 4, 5, 5, 6]
      : [0, 0, 0, 1, 1, 2, 3, 4, 5, 6];
  const kind = table[Math.floor(random(w) * table.length)];
  s.cargo.push({
    id: ++s.serial,
    kind,
    value: kind === 6 ? 2 + Math.floor(random(w) * 7) : goods[kind].value,
    ...spot,
    z: ground(spot.x, spot.y),
    vx: 0,
    vy: 0,
    vz: 0,
    angle: 0,
    stable: 0,
    tilt: 0,
  });
}
function init(w: World) {
  const s: ForkliftState = {
    trucks: {},
    bays: perimeterBays(w.players),
    racks: warehouseRacks(w.players.length),
    cargo: [],
    serial: 0,
    next: 2,
    round: 1,
    roundEnd: roundSeconds,
    eliminated: [],
  };
  w.forklift = s;
  w.limit = roundSeconds * Math.max(1, w.players.length - 1);
  for (const [i, p] of w.players.entries()) {
    const bay = s.bays[i];
    p.x = bay.x;
    p.y = bay.y;
    s.trucks[p.id] = freshTruck(bay.angle);
  }
  for (let i = 0; i < supplyCount(w.players.length); i++) spawn(w);
}

function advanceRound(w: World, active: Body[]) {
  const s = w.forklift!;
  active.sort((a, b) => standing(a, b, s));
  const last = active[active.length - 1];
  const tied = active.filter((p) => standing(p, last, s) === 0);
  const out = tied[Math.floor(random(w) * tied.length)];
  out.alive = false;
  out.vx = out.vy = 0;
  s.eliminated.push(out.id);
  s.lastOut = { id: out.id, at: w.t };
  if (active.length === 2) {
    w.done = true;
    return;
  }
  s.round++;
  s.roundEnd = s.round * roundSeconds;
  s.next = w.t + 1;
  s.event = undefined;
  s.cargo = [];
  const remaining = w.players.filter((p) => p.alive);
  s.bays = perimeterBays(remaining);
  for (const [i, p] of remaining.entries()) {
    const bay = s.bays[i];
    const prior = s.trucks[p.id];
    s.trucks[p.id] = freshTruck(
      bay.angle,
      prior.totalDelivered,
      prior.totalPoints,
    );
    p.x = bay.x;
    p.y = bay.y;
    p.vx = p.vy = p.score = 0;
  }
  for (let i = 0; i < supplyCount(active.length - 1); i++) spawn(w);
}

function release(p: Body, t: Truck, c: Cargo, fling = false) {
  t.load = undefined;
  c.owner = undefined;
  c.vx = p.vx * 0.55 + (fling ? Math.cos(t.angle) * 9 : 0);
  c.vy = p.vy * 0.55 + (fling ? Math.sin(t.angle) * 9 : 0);
  c.vz = fling ? 4.7 : 0;
  c.stable = 0;
}

function confine(
  o: { x: number; y: number; vx: number; vy: number },
  r: number,
  racks: ForkliftState["racks"],
) {
  if (Math.abs(o.x) > width - r) {
    o.x = Math.sign(o.x) * (width - r);
    o.vx *= -0.2;
  }
  if (Math.abs(o.y) > depth - r) {
    o.y = Math.sign(o.y) * (depth - r);
    o.vy *= -0.2;
  }
  for (const a of racks) {
    const dx = o.x - a.x,
      dy = o.y - a.y,
      px = a.w / 2 + r - Math.abs(dx),
      py = a.d / 2 + r - Math.abs(dy);
    if (px <= 0 || py <= 0) continue;
    if (px < py) {
      o.x += (Math.sign(dx) || 1) * px;
      o.vx *= -0.25;
    } else {
      o.y += (Math.sign(dy) || 1) * py;
      o.vy *= -0.25;
    }
  }
}

function separation(
  a: { x: number; y: number; vx: number; vy: number },
  b: typeof a,
  range: number,
  mass: number,
) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    d = Math.hypot(dx, dy);
  if (d >= range) return 0;
  const nx = d > 0.001 ? dx / d : 1,
    ny = d > 0.001 ? dy / d : 0;
  const overlap = range - d,
    force = Math.max(0, (a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
  const share = mass / (1 + mass);
  a.x -= nx * overlap * share;
  a.y -= ny * overlap * share;
  b.x += nx * overlap * (1 - share);
  b.y += ny * overlap * (1 - share);
  a.vx -= nx * force * share;
  a.vy -= ny * force * share;
  b.vx += nx * force * (1 - share);
  b.vy += ny * force * (1 - share);
  return force;
}

function drive(p: Body, input: Input, w: World, dt: number) {
  const s = w.forklift!,
    t = s.trucks[p.id];
  const c = s.cargo.find((c) => c.id === t.load);
  const speed = Math.hypot(p.vx, p.vy);
  if (input.forkReset && t.stuck >= 2 && !t.reset) {
    if (c) release(p, t, c);
    t.reset = w.t + 2;
  }
  if (t.reset) {
    if (w.t < t.reset) return;
    const bay = s.bays.find((b) => b.id === p.id)!;
    const safe = [
      bay,
      { x: bay.x + 1.6, y: bay.y },
      { x: bay.x - 1.6, y: bay.y },
    ].find(
      (spot) =>
        !w.players.some((other) => other !== p && dist(spot, other) < 1.5) &&
        !s.cargo.some((item) => dist(spot, item) < 1.35),
    );
    if (!safe) return;
    p.x = safe.x;
    p.y = safe.y;
    p.vx = p.vy = 0;
    t.angle = bay.angle;
    t.height = t.reset = t.stuck = t.lean = 0;
  }
  const power = Math.min(1, Math.hypot(input.x, input.y));
  const mass = c ? goods[c.kind].mass : 0;
  const desired = power > 0.06 ? Math.atan2(input.y, input.x) : t.angle;
  const reverse = Math.abs(angleDiff(desired, t.angle)) > 2.45;
  const delta = angleDiff(desired + (reverse ? Math.PI : 0), t.angle);
  const turn = clamp(
    delta,
    (-dt * 3.4) / (1 + speed * 0.1 + mass * 0.08),
    (dt * 3.4) / (1 + speed * 0.1 + mass * 0.08),
  );
  t.angle += turn;
  t.lean +=
    (clamp(-turn * speed * (1.2 + t.height * 0.45), -0.25, 0.25) - t.lean) *
    dt *
    8;
  if (input.forkBoost && power > 0.2 && w.t >= t.boost) t.boost = w.t + 4;
  const fast = t.boost - w.t > 3.45;
  const target =
    (power *
      (reverse ? -3.1 : fast ? 8.4 : 5.6) *
      Math.max(0.18, Math.cos(delta))) /
    (1 + mass * 0.09);
  const ease = Math.min(1, (dt * (power > 0.06 ? 5.8 : 7)) / (1 + mass * 0.28));
  p.vx += (Math.cos(t.angle) * target - p.vx) * ease;
  p.vy += (Math.sin(t.angle) * target - p.vy) * ease;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  confine(p, 0.62, s.racks);
  t.stuck =
    power > 0.72 && speed < 0.34 ? t.stuck + dt : Math.max(0, t.stuck - dt);
  t.bed = ground(p.x, p.y);
  const tip = fork(p, t);
  const near = s.cargo.find(
    (item) =>
      item.owner === undefined &&
      item.delivered === undefined &&
      Math.abs(item.vz) < 0.5 &&
      dist(tip, item) < 0.62 &&
      dist(p, item) > 0.78 &&
      Math.abs(angleDiff(Math.atan2(item.y - p.y, item.x - p.x), t.angle)) <
        0.32 &&
      Math.abs(item.z - (t.bed + t.height)) < 0.22,
  );
  t.target = c ? undefined : near?.id;
  if (!c && input.forkUp && near) {
    near.owner = near.handler = p.id;
    near.on = undefined;
    t.load = near.id;
    return;
  }
  t.height = clamp(
    t.height + (Number(!!input.forkUp) - Number(!!input.forkDown)) * dt * 1.7,
    0,
    2.6,
  );
  if (!c) return;
  c.x = tip.x;
  c.y = tip.y;
  c.angle = t.angle;
  const support = supportAt(c, s, t.bed + t.height + 0.05);
  c.z = Math.max(t.bed + t.height, support.z);
  c.tilt = t.lean * 0.6;
  if (input.forkFling && w.t >= t.fling) {
    t.fling = w.t + 5;
    release(p, t, c, true);
  } else if (input.forkDown && t.bed + t.height <= support.z + 0.015) {
    release(p, t, c);
    c.vx = c.vy = 0;
    c.on = support.on;
  } else if (t.height > 1.4 && Math.abs(t.lean) > 0.16 && mass >= 2)
    release(p, t, c);
}

function supportAt(c: Cargo, s: ForkliftState, ceiling: number) {
  let z = ground(c.x, c.y),
    on: number | undefined;
  for (const b of s.cargo) {
    if (
      b === c ||
      b.owner !== undefined ||
      b.delivered !== undefined ||
      Math.abs(b.vz) > 0.25
    )
      continue;
    const top = b.z + goods[b.kind].height;
    if (top <= ceiling && top > z && dist(c, b) < bottom(b) * 0.75) {
      z = top;
      on = b.id;
    }
  }
  return { z, on };
}

function update(w: World, dt: number) {
  const s = w.forklift!;
  const active = w.players.filter((p) => p.alive);
  for (const [i, p] of active.entries()) {
    const t = s.trucks[p.id];
    if (t.reset) continue;
    for (const other of active.slice(i + 1)) {
      const ot = s.trucks[other.id];
      if (ot.reset || Math.abs(t.bed - ot.bed) > 0.5) continue;
      const force = separation(p, other, 1.32, 1);
      if (force > 2.5)
        for (const driver of [p, other]) {
          const truck = s.trucks[driver.id];
          truck.hit = w.t;
          const load = s.cargo.find((c) => c.id === truck.load);
          if (load && force > 4.2 - truck.height) release(driver, truck, load);
        }
    }
    for (const c of s.cargo) {
      if (
        c.owner !== undefined ||
        c.delivered !== undefined ||
        c.z > t.bed + 1.05
      )
        continue;
      const force = separation(
        p,
        c,
        0.61 + goods[c.kind].width * 0.41,
        goods[c.kind].mass,
      );
      if (force > 4 && c.kind === 3) c.broken = true;
    }
    confine(p, 0.62, s.racks);
    const held = s.cargo.find((c) => c.id === t.load);
    if (held) {
      const tip = fork(p, t);
      Object.assign(held, tip);
      confine(held, goods[held.kind].width * 0.55, s.racks);
      if (dist(held, tip) > 0.015) {
        release(p, t, held);
        continue;
      }
      for (const other of s.cargo) {
        if (
          other === held ||
          other.delivered !== undefined ||
          Math.abs(held.z - other.z) >= goods[other.kind].height - 0.03
        )
          continue;
        if (dist(held, other) >= (bottom(held) + bottom(other)) * 0.78)
          continue;
        release(p, t, held);
        break;
      }
    }
  }
  for (const c of s.cargo) {
    if (c.owner !== undefined || c.delivered !== undefined) continue;
    const was = c.z;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    confine(c, goods[c.kind].width * 0.56, s.racks);
    const support = supportAt(c, s, was + 0.08);
    c.vz -= 13 * dt;
    c.z = Math.max(support.z, was + c.vz * dt);
    if (c.z === support.z) {
      if (c.kind === 3 && c.vz < -5.8) c.broken = true;
      c.vz = c.vz < -2.1 ? -c.vz * (c.kind === 2 ? 0.37 : 0.18) : 0;
      if (c.on !== undefined && support.on === undefined) {
        c.vx += 0.85;
        c.tilt = 0.36;
      }
      c.on = support.on;
      c.vx *= Math.exp(-dt * (c.kind === 2 ? 2.5 : 5.8));
      c.vy *= Math.exp(-dt * (c.kind === 2 ? 2.5 : 5.8));
    }
    c.tilt *= Math.exp(-dt * 4);
    const bay = s.bays.find(
      (b) =>
        b.id === c.handler &&
        active.some((p) => p.id === b.id) &&
        Math.abs(c.x - b.x) + bottom(c) < 1.75 &&
        Math.abs(c.y - b.y) + bottom(c) < 1.48,
    );
    c.stable =
      bay && c.z === support.z && Math.hypot(c.vx, c.vy, c.vz) < 0.2
        ? c.stable + dt
        : 0;
    if (bay && c.stable >= 0.5) {
      const p = w.players.find((p) => p.id === bay.id)!;
      const points = c.broken ? 1 : c.value;
      p.score += points;
      s.trucks[p.id].delivered++;
      s.trucks[p.id].totalDelivered++;
      s.trucks[p.id].totalPoints += points;
      c.delivered = w.t;
      s.event = { id: p.id, points, x: c.x, y: c.y, t: w.t };
    }
  }
  for (const [i, c] of s.cargo.entries()) {
    if (c.delivered !== undefined || c.owner !== undefined) continue;
    for (const b of s.cargo.slice(i + 1)) {
      if (
        b.delivered !== undefined ||
        b.owner !== undefined ||
        Math.abs(c.z - b.z) > 0.65
      )
        continue;
      const force = separation(
        c,
        b,
        (bottom(c) + bottom(b)) * 0.82,
        goods[b.kind].mass / goods[c.kind].mass,
      );
      if (force > 3.8) {
        if (c.kind === 3) c.broken = true;
        if (b.kind === 3) b.broken = true;
      }
    }
  }
  s.cargo = s.cargo.filter(
    (c) => c.delivered === undefined || w.t - c.delivered < 0.65,
  );
  if (active.length > 1 && w.t + 1e-8 >= s.roundEnd) {
    advanceRound(w, active);
  } else if (w.t >= s.next && s.cargo.length < supplyCount(active.length)) {
    spawn(w);
    s.next = w.t + Math.max(0.55, 1.65 - active.length * 0.09);
  }
}

function forkliftRank(w: World, p: Body) {
  const s = w.forklift!;
  const out = s.eliminated.indexOf(p.id);
  if (out >= 0) return w.players.length - out;
  return (
    1 +
    w.players.filter((other) => other.alive && standing(other, p, s) < 0).length
  );
}

export function forkliftHud(w: World, id: number): ForkliftHud {
  const s = w.forklift!,
    t = s.trucks[id],
    p = w.players.find((p) => p.id === id)!;
  const c = s.cargo.find((c) => c.id === t.load);
  return {
    score: p.score,
    rank: forkliftRank(w, p),
    eliminated: !p.alive,
    delivered: t.delivered,
    height: t.height,
    speed: Math.hypot(p.vx, p.vy),
    mass: c ? goods[c.kind].mass : 0,
    boost: Math.max(0, t.boost - w.t),
    fling: Math.max(0, t.fling - w.t),
    stuck: t.stuck >= 2 || t.reset > 0,
    unstable: Math.abs(t.lean) > 0.11 && t.height > 1,
  };
}

export const forkliftFrenzy: Module = {
  id: "forklift-frenzy",
  title: "Forklift Frenzy",
  description:
    "Lái xe nâng, xếp pallet và giao hàng về ô của bạn trong nhà kho 3D.",
  icon: "1f4e6",
  action: "Nâng hàng",
  min: 2,
  max: 12,
  seconds: roundSeconds * 11,
  playerCollision: false,
  init,
  move: drive,
  update,
  rank: (p, w) => -forkliftRank(w, p),
};

export function forkliftBot(w: World, p: Body): Input {
  const state = w.forklift!;
  const truck = state.trucks[p.id];
  const bay = state.bays.find((candidate) => candidate.id === p.id)!;
  const idle = { x: 0, y: 0, action: false };
  if (truck.stuck >= 2) return { ...idle, forkReset: true };
  const inBay = (item: { x: number; y: number }) =>
    Math.abs(item.x - bay.x) < 0.68 && Math.abs(item.y - bay.y) < 0.49;
  const alreadyDropping = (item: Cargo) => item.handler === p.id && inBay(item);
  if (truck.target !== undefined && truck.load === undefined) {
    const eligible = state.cargo.find((item) => item.id === truck.target);
    if (
      eligible &&
      !alreadyDropping(eligible) &&
      !state.racks.some(
        (r) =>
          Math.abs(r.x - eligible.x) < r.w / 2 + 0.75 &&
          Math.abs(r.y - eligible.y) < r.d / 2 + 0.75,
      )
    )
      return { ...idle, forkUp: true };
  }

  const load = state.cargo.find((item) => item.id === truck.load);
  const tip = fork(p, truck);
  const cargo =
    load ??
    state.cargo
      .filter(
        (item) =>
          item.owner === undefined &&
          item.delivered === undefined &&
          item.on === undefined &&
          !alreadyDropping(item) &&
          !state.racks.some(
            (r) =>
              Math.abs(r.x - item.x) < r.w / 2 + 1 &&
              Math.abs(r.y - item.y) < r.d / 2 + 1,
          ),
      )
      .reduce<Cargo | undefined>((best, item) => {
        const cost = (c: Cargo) => dist(tip, c) + dist(c, bay) * 0.25;
        return !best || cost(item) < cost(best) ? item : best;
      }, undefined);
  if (!cargo) return idle;
  if (load && inBay(tip))
    return { ...idle, forkDown: Math.hypot(p.vx, p.vy) < 0.65 };

  let goal: { x: number; y: number } = load ? bay : cargo;
  for (const rack of state.racks) {
    const edgeX = rack.w / 2 + (load ? 2.1 : 1.25);
    const edgeY = rack.d / 2 + (load ? 2.1 : 1.25);
    const steps = Math.ceil(dist(p, goal) * 2);
    const blocked = Array.from(
      { length: steps },
      (_, i) => (i + 1) / steps,
    ).some(
      (f) =>
        Math.abs(p.x + (goal.x - p.x) * f - rack.x) < edgeX &&
        Math.abs(p.y + (goal.y - p.y) * f - rack.y) < edgeY,
    );
    if (!blocked) continue;
    const corners = [-1, 1].flatMap((x) =>
      [-1, 1].map((y) => ({
        x: rack.x + x * (edgeX + 0.25),
        y: rack.y + y * (edgeY + 0.25),
      })),
    );
    const cost = (corner: { x: number; y: number }) =>
      dist(p, corner) + dist(goal, corner);
    goal =
      corners
        .filter((corner) => dist(p, corner) > 1.4)
        .sort((a, b) => cost(a) - cost(b))[0] ?? goal;
    break;
  }
  const bearing = Math.atan2(goal.y - p.y, goal.x - p.x);
  const reach = dist(p, goal);
  const front = Math.abs(angleDiff(bearing, truck.angle)) < 0.8;
  const turn = truck.angle + clamp(angleDiff(bearing, truck.angle), -1.3, 1.3);
  const power = front ? clamp((reach - 1.34) * 0.43, 0.09, 1) : 0.16;
  return {
    x: Math.cos(turn) * power,
    y: Math.sin(turn) * power,
    action: false,
    forkDown: !load,
  };
}
