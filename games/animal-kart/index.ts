import {
  random,
  type Body,
  type Input,
  type Module,
  type World,
} from "../../packages/shared/model";
import { kartRules as rules, type KartItem } from "./config";
import {
  courses,
  gate,
  laps,
  project,
  segment,
  trackById,
  type Point,
} from "./tracks";

export interface Car {
  id: number;
  angle: number;
  previous: Point;
  speed: number;
  checkpoint: number;
  approachedCheckpoint?: number;
  missedLapAt?: number;
  lap: number;
  progress: number;
  rank: number;
  coins: number;
  item?: KartItem;
  used: number;
  overtakes: number;
  lapAt: number;
  best: number;
  finished: number;
  drift: number;
  sliding: boolean;
  turbo: number;
  stuck: number;
  wrong: number;
  falling: number;
  invulnerable: number;
  shield: boolean;
  magnet: number;
  golden: number;
  itemReady: number;
  air: number;
  shortcut: boolean;
  rocket?: number;
  impact?: { at: number; kind: string; force: number };
}
type Pickup = { x: number; y: number; at: number; kind: "box" | "coin" };
type Hazard = {
  kind: "banana" | "oil" | "rocket" | "homing" | "freeze";
  owner: number;
  x: number;
  y: number;
  angle: number;
  until: number;
};
export type TrackTrap = {
  x: number;
  y: number;
  radius: number;
  warn: number;
  until: number;
  kind: "lightning" | "rocks" | "oil";
};
export interface KartState {
  trackTraps?: TrackTrap[];
  trapWave?: number;
  nextTrap?: number;
  trackAlert?: { label: string; at: number };
  map: string;
  cars: Record<number, Car>;
  pickups: Pickup[];
  hazards: Hazard[];
  finishAt: number;
  finalLap: boolean;
  leader: number;
  event?: { at: number; id: number; label: string };
}
export type KartHud = Pick<
  Car,
  | "rank"
  | "lap"
  | "coins"
  | "item"
  | "speed"
  | "drift"
  | "wrong"
  | "falling"
  | "finished"
  | "impact"
> & {
  finalLap: boolean;
  trackAlert?: string;
  turboActive?: boolean;
  missedCheckpoint?: boolean;
};
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const angleDelta = (a: number, b: number) =>
  Math.atan2(Math.sin(a - b), Math.cos(a - b));
function crossing(
  p: Body,
  old: Point,
  path: Point[],
  index: number,
  half: number,
) {
  const [x, y] = path[index],
    next = path[(index + 1) % path.length],
    prev = path[(index + path.length - 1) % path.length];
  const dx = next[0] - prev[0],
    dy = next[1] - prev[1],
    length = Math.hypot(dx, dy);
  const fx = dx / length,
    fy = dy / length;
  const before = (old[0] - x) * fx + (old[1] - y) * fy;
  const after = (p.x - x) * fx + (p.y - y) * fy;
  if (before >= 0 || after < 0) return false;
  const t = -before / (after - before);
  return (
    Math.abs(
      (old[0] + (p.x - old[0]) * t - x) * fy -
        (old[1] + (p.y - old[1]) * t - y) * fx,
    ) < half
  );
}
// The visible finish line stays strict. Invisible waypoints accept the
// shoulder of the track and a short re-entry after a wide corner.
function crossedCheckpoint(
  p: Body,
  c: Car,
  path: Point[],
  roadWidth: number,
  projected: ReturnType<typeof project>,
) {
  const index = gate(c.checkpoint);
  if (c.checkpoint === 0)
    return crossing(p, c.previous, path, index, roadWidth / 2 + rules.radius);
  if (crossing(p, c.previous, path, index, roadWidth * 0.78)) return true;

  const span = gate(1);
  const offset = (sample: number) =>
    ((sample - index + path.length * 1.5) % path.length) - path.length / 2;
  const after = offset(projected.index + projected.t);
  if (Math.abs(after) > span * 0.42 || projected.distance > roadWidth * 0.58)
    return false;

  const previous = project(...c.previous, path);
  const before = offset(previous.index + previous.t);
  if (
    (before < 0 &&
      before >= -span * 0.42 &&
      previous.distance <= roadWidth * 0.58) ||
    (after < 0 && after >= -span * 0.42)
  ) {
    c.approachedCheckpoint = c.checkpoint;
  }
  return (
    c.approachedCheckpoint === c.checkpoint &&
    after >= 0 &&
    after > before &&
    after - before <= span * 0.42
  );
}

function notice(w: World, id: number, label: string) {
  w.kart!.event = { at: w.t, id, label };
}
export function setupKart(w: World, id: string) {
  const map = trackById(id),
    path = courses[map.id];
  const a = Math.atan2(path[1][1] - path[0][1], path[1][0] - path[0][0]);
  const state: KartState = {
    map: map.id,
    cars: {},
    pickups: [],
    hazards: [],
    finishAt: 0,
    finalLap: false,
    leader: -1,
  };
  w.kart = state;
  const columns = w.players.length > 6 ? 4 : Math.min(3, w.players.length);
  w.players.forEach((p, i) => {
    const back = 23 + Math.floor(i / columns) * 35,
      side = ((i % columns) - (columns - 1) / 2) * 34;
    p.x = path[0][0] - Math.cos(a) * back - Math.sin(a) * side;
    p.y = path[0][1] - Math.sin(a) * back + Math.cos(a) * side;
    state.cars[p.id] = {
      id: p.id,
      angle: a,
      previous: [p.x, p.y],
      speed: 0,
      checkpoint: 0,
      lap: 0,
      progress: 0,
      rank: i + 1,
      coins: 0,
      used: 0,
      overtakes: 0,
      lapAt: 0,
      best: 0,
      finished: 0,
      drift: 0,
      sliding: false,
      turbo: 0,
      stuck: 0,
      wrong: 0,
      falling: 0,
      invulnerable: 0,
      shield: false,
      magnet: 0,
      golden: 0,
      itemReady: 0,
      air: 0,
      shortcut: false,
    };
  });
  for (let i = 1; i < map.nodes.length; i++) {
    const index = gate(i),
      center = path[index],
      next = path[index + 1],
      angle = Math.atan2(next[1] - center[1], next[0] - center[0]);
    for (const side of [-1, 1]) {
      const offset = side * map.width * 0.21;
      state.pickups.push({
        x: center[0] - Math.sin(angle) * offset,
        y: center[1] + Math.cos(angle) * offset,
        at: 0,
        kind: i % 3 === 2 ? "box" : "coin",
      });
    }
  }
}

function useItem(p: Body, c: Car, w: World) {
  const item = c.item;
  if (!item || w.t < c.itemReady) return;
  const state = w.kart!;
  c.item = undefined;
  c.used++;
  switch (item) {
    case "nitro":
      c.turbo = w.t + 1.6;
      return;
    case "golden":
      if (c.golden <= w.t) c.golden = w.t + 4.5;
      c.itemReady = w.t + 0.8;
      c.turbo = w.t + 1.4;
      if (c.golden - w.t > 0.45) c.item = "golden";
      return;
    case "shield":
      c.shield = true;
      return;
    case "magnet":
      c.magnet = w.t + 6;
      return;
    case "emp":
      for (const other of w.players)
        if (other !== p && Math.hypot(p.x - other.x, p.y - other.y) < 165)
          hit(w, other, 1.25);
      return;
    default: {
      const behind = item === "banana" || item === "oil";
      const d = behind ? -35 : 30;
      state.hazards.push({
        kind: item,
        owner: p.id,
        x: p.x + Math.cos(c.angle) * d,
        y: p.y + Math.sin(c.angle) * d,
        angle: c.angle,
        until: w.t + (behind ? 13 : 2.7),
      });
    }
  }
}
function hit(w: World, p: Body, duration: number, kind = "Trúng vật phẩm") {
  const c = w.kart!.cars[p.id];
  if (c.invulnerable > w.t || c.finished || c.falling) return false;
  c.invulnerable = w.t + rules.invulnerable;
  c.impact = {
    at: w.t,
    kind: c.shield ? "Khiên đã chặn đòn" : kind,
    force: duration,
  };
  if (c.shield) {
    c.shield = false;
    return true;
  }
  c.stuck = w.t + duration;
  c.coins = Math.max(0, c.coins - 2);
  c.speed *= 0.43;
  p.hit = w.t;
  notice(w, p.id, kind);
  return true;
}

function drive(p: Body, input: Input, w: World, dt: number) {
  const s = w.kart!,
    c = s.cars[p.id],
    map = trackById(s.map),
    path = courses[s.map];
  c.previous = [p.x, p.y];
  if (c.finished) {
    p.vx = p.vy = 0;
    c.speed = 0;
    return;
  }
  if (c.falling) {
    if (w.t < c.falling) return;
    const index = gate(
      (c.checkpoint - 1 + map.nodes.length) % map.nodes.length,
    );
    const start = c.checkpoint === 0 && c.lap === 0;
    const spawnIndex = start ? 0 : index;
    const point = path[spawnIndex],
      next = path[(spawnIndex + 1) % path.length];
    c.angle = Math.atan2(next[1] - point[1], next[0] - point[0]);
    // Start behind the expected gate if this car has yet to cross the grid.
    const offset = start ? -18 : 13;
    p.x = point[0] + Math.cos(c.angle) * offset;
    p.y = point[1] + Math.sin(c.angle) * offset;
    c.previous = [p.x, p.y];
    c.approachedCheckpoint = undefined;
    c.falling = 0;
    c.speed = 0;
    c.shortcut = false;
    c.invulnerable = w.t + 1.2;
    p.vx = p.vy = 0;
  }
  if (!p.online) {
    c.speed = 0;
    p.vx = p.vy = 0;
    c.sliding = false;
    c.drift = 0;
    return;
  }
  if (c.item === "golden" && c.golden && w.t >= c.golden) c.item = undefined;
  if (input.action) useItem(p, c, w);
  if (c.rocket !== undefined) {
    if (c.rocket > 0) {
      c.turbo = w.t + 1.4;
      notice(w, p.id, "Rocket Start!");
    } else if (c.rocket < 0) c.stuck = w.t + 0.55;
    c.rocket = undefined;
  }
  const position = project(p.x, p.y, path),
    node = Math.floor(position.index / gate(1));
  const surface = map.zones.find(([index]) => index === node)?.[1];
  const shortcut = map.shortcut;
  if (shortcut && c.checkpoint === shortcut[0] + 1) {
    const line = segment(
      p.x,
      p.y,
      map.nodes[shortcut[0]],
      map.nodes[shortcut[1]],
    );
    if (line.distance < map.width * 0.23 && line.t < 0.18) c.shortcut = true;
    if (c.shortcut && line.distance > map.width * 0.33) c.shortcut = false;
  }
  const onRoad = position.distance <= map.width / 2 || c.shortcut;
  if (
    map.gaps &&
    node >= map.gaps[0] &&
    node <= map.gaps[1] &&
    position.distance > map.width * 0.64 &&
    c.air <= w.t
  ) {
    c.falling = w.t + rules.respawn;
    c.speed = 0;
    c.drift = 0;
    c.sliding = false;
    p.vx = p.vy = 0;
    return;
  }
  if (onRoad && surface === "boost") c.turbo = Math.max(c.turbo, w.t + 0.32);
  if (
    onRoad &&
    surface === "jump" &&
    Math.abs(c.speed) > 120 &&
    c.air + 0.75 < w.t
  ) {
    c.air = w.t + 0.6;
    c.turbo = Math.max(c.turbo, w.t + 0.65);
  }
  const slow = !onRoad
    ? 0.56
    : surface === "mud"
      ? 0.68
      : surface === "lava"
        ? 0.62
        : 1;
  const boosted = c.turbo > w.t;
  const catchup = c.rank > w.players.length * 0.65 ? 1.045 : 1;
  const cap =
    rules.speed *
    (1 + c.coins * 0.007) *
    catchup *
    (boosted ? 1.45 : 1) *
    slow *
    (c.stuck > w.t ? 0.52 : 1);
  const throttle = input.brake ? -1 : input.gas ? 1 : 0;
  const drift =
    !!input.drift && Math.abs(input.x) > 0.18 && c.speed > 95 && onRoad;
  if (drift) c.drift = Math.min(2.1, c.drift + dt * Math.abs(input.x));
  else if (!input.drift || c.speed < 65) {
    if (c.drift >= rules.driftCharge && !input.drift) {
      c.turbo = w.t + 0.48 + c.drift * 0.56;
      notice(w, p.id, "Mini Turbo!");
    }
    c.drift = 0;
  }
  c.sliding = drift;
  const acceleration =
    rules.acceleration * (surface === "sand" ? 0.61 : 1) * (boosted ? 2.25 : 1);
  const aim = throttle === 1 ? cap : throttle === -1 ? -rules.reverse : 0;
  const rate =
    throttle === -1 && c.speed > 0 ? 690 : throttle === 0 ? 118 : acceleration;
  c.speed += clamp(aim - c.speed, -rate * dt, rate * dt);
  if (c.speed > cap) c.speed = Math.max(cap, c.speed - 320 * dt);
  c.angle +=
    input.x *
    rules.steer *
    (drift ? 1.22 : 1) *
    (c.speed < 0 ? -1 : 1) *
    clamp(Math.abs(c.speed) / 90, 0, 1) *
    dt *
    rules.pace;
  const grip =
    1 -
    Math.exp(
      -dt *
        rules.pace *
        (drift ? rules.driftGrip : surface === "ice" ? 3 : rules.traction),
    );
  p.vx += (Math.cos(c.angle) * c.speed - p.vx) * grip;
  p.vy += (Math.sin(c.angle) * c.speed - p.vy) * grip;
  p.x = clamp(p.x + p.vx * dt * rules.pace, 25, 1895);
  p.y = clamp(p.y + p.vy * dt * rules.pace, 115, 1040);
  const reverse =
    p.vx * Math.cos(position.angle) + p.vy * Math.sin(position.angle) < -52;
  c.wrong = reverse && onRoad ? c.wrong + dt : Math.max(0, c.wrong - 3 * dt);
}

function ranks(w: World) {
  return Object.values(w.kart!.cars).sort(
    (a, b) =>
      Number(b.finished > 0) - Number(a.finished > 0) ||
      (a.finished && b.finished
        ? a.finished - b.finished
        : b.progress - a.progress) ||
      a.id - b.id,
  );
}
function pickup(w: World, car: Car, p: Body) {
  const s = w.kart!;
  for (const box of s.pickups) {
    if (box.at > w.t || (box.kind === "box" && car.item)) continue;
    if (
      Math.hypot(box.x - p.x, box.y - p.y) >
      (box.kind === "coin" && car.magnet > w.t ? 128 : rules.pickup)
    )
      continue;
    box.at = w.t + rules.refill;
    if (box.kind === "coin") car.coins = Math.min(10, car.coins + 1);
    else {
      const pool: KartItem[] =
        car.rank === 1
          ? ["banana", "shield", "oil", "nitro", "magnet"]
          : car.rank > w.players.length * 0.6
            ? ["nitro", "golden", "homing", "freeze", "emp", "nitro"]
            : [
                "nitro",
                "banana",
                "rocket",
                "homing",
                "shield",
                "oil",
                "freeze",
                "magnet",
                "emp",
              ];
      car.item = pool[Math.floor(random(w) * pool.length)];
      car.golden = 0;
      notice(w, p.id, "Nhặt vật phẩm");
    }
  }
}
export function obstaclePoint(id: string, time: number): Point | undefined {
  const map = trackById(id);
  if (map.obstacle === undefined) return;
  const i = gate(map.obstacle),
    path = courses[id],
    [x, y] = path[i];
  const a = Math.atan2(path[i + 1][1] - y, path[i + 1][0] - x);
  const d = (0.29 + Math.sin(time * 1.45) * 0.08) * map.width;
  return [x - Math.sin(a) * d, y + Math.cos(a) * d];
}
const trapLabels = { lightning: "SẤM SÉT", rocks: "ĐÁ RƠI", oil: "ĐƯỜNG TRƠN" };
function trackWave(w: World, active: Body[]) {
  const s = w.kart!;
  const traps = (s.trackTraps ??= []);
  for (let i = traps.length - 1; i >= 0; i--)
    if (traps[i].until <= w.t) traps.splice(i, 1);
  if (!active.length || w.t < (s.nextTrap ?? 7)) return;
  const map = trackById(s.map), path = courses[s.map];
  const wave = s.trapWave ?? 0;
  const kind = (["lightning", "rocks", "oil"] as const)[wave % 3];
  s.trackAlert = { label: trapLabels[kind], at: w.t };
  const count = Math.min(3, 1 + Math.floor(random(w) * 2) + Number(active.length >= 8));
  const obstacle = obstaclePoint(s.map, 0);
  for (let attempt = 0; traps.length < count && attempt < 70; attempt++) {
    const index = 4 + Math.floor(random(w) * (path.length - 8));
    const [ax, ay] = path[index], [bx, by] = path[(index + 1) % path.length];
    const along = random(w), angle = Math.atan2(by - ay, bx - ax);
    const offset = map.width * (random(w) < .5 ? -.27 : .27);
    const x = ax + (bx - ax) * along - Math.sin(angle) * offset;
    const y = ay + (by - ay) * along + Math.cos(angle) * offset;
    if (project(x, y, path).distance < map.width * .24 ||
      Math.hypot(x - path[0][0], y - path[0][1]) < 145 ||
      (obstacle && Math.hypot(x - obstacle[0], y - obstacle[1]) < 185) ||
      traps.some(trap => Math.hypot(x - trap.x, y - trap.y) < 200))
      continue;
    traps.push({
      kind,
      x,
      y,
      radius: map.width * (kind === "oil" ? .18 : .21),
      warn: w.t + 1.55,
      until: w.t + (kind === "lightning" ? 4.5 : kind === "oil" ? 7 : 5.4),
    });
  }
  s.trapWave = wave + 1;
  s.nextTrap = w.t + Math.max(11, 16 - wave * 0.5);
}
function update(w: World, dt: number) {
  const s = w.kart!,
    map = trackById(s.map),
    path = courses[s.map],
    n = map.nodes.length;
  const active = w.players.filter(
    (p) => p.alive && !s.cars[p.id].finished && !s.cars[p.id].falling,
  );
  trackWave(w, active);
  for (let i = 0; i < active.length; i++)
    for (let j = i + 1; j < active.length; j++) {
      const a = active[i],
        b = active[j],
        dx = b.x - a.x,
        dy = b.y - a.y,
        d = Math.hypot(dx, dy);
      if (
        d >= rules.radius * 2 ||
        s.cars[a.id].air > w.t ||
        s.cars[b.id].air > w.t
      )
        continue;
      const correction = (rules.radius * 2 - d) * 0.5,
        x = d ? dx / d : 1,
        y = d ? dy / d : 0;
      a.x -= x * correction;
      a.y -= y * correction;
      b.x += x * correction;
      b.y += y * correction;
      const force = (a.vx - b.vx) * x + (a.vy - b.vy) * y;
      if (force > 65) {
        const shock = Math.min(0.65, force / 500);
        a.vx -= x * force * 0.34;
        a.vy -= y * force * 0.34;
        b.vx += x * force * 0.34;
        b.vy += y * force * 0.34;
        for (const c of [s.cars[a.id], s.cars[b.id]])
          if (w.t - (c.impact?.at ?? -1) >= 0.35) {
            c.impact = { at: w.t, kind: "Va chạm xe", force: shock };
            c.speed *= 1 - shock * 0.18;
          }
      }
    }
  const obstacle = obstaclePoint(s.map, w.t);
  for (const p of active) {
    const c = s.cars[p.id];
    for (const trap of s.trackTraps ?? []) {
      if (
        trap.warn <= w.t &&
        Math.hypot(p.x - trap.x, p.y - trap.y) < trap.radius &&
        c.air <= w.t &&
        hit(w, p, trap.kind === "oil" ? 1.05 : 0.72, trapLabels[trap.kind])
      ) {
        if (trap.kind === "oil" && c.stuck > w.t)
          c.angle += (p.id % 2 ? 1 : -1) * 0.72;
        break;
      }
    }
    if (obstacle && Math.hypot(p.x - obstacle[0], p.y - obstacle[1]) < 33)
      hit(w, p, 0.62, "Va chạm chướng ngại");
    const projected = project(p.x, p.y, path);
    if (
      c.lap > 0 &&
      c.checkpoint !== 0 &&
      crossing(p, c.previous, path, 0, map.width / 2 + rules.radius)
    )
      c.missedLapAt = w.t;
    const shortcut = map.shortcut;
    if (
      shortcut &&
      c.shortcut &&
      Math.hypot(
        p.x - map.nodes[shortcut[1]][0],
        p.y - map.nodes[shortcut[1]][1],
      ) <
        map.width * 0.32
    ) {
      c.checkpoint = shortcut[1] + 1;
      c.approachedCheckpoint = undefined;
      c.shortcut = false;
    } else if (crossedCheckpoint(p, c, path, map.width, projected)) {
      if (c.checkpoint === 0) {
        if (c.lap > 0) {
          const lapTime = w.t - c.lapAt;
          c.best = c.best ? Math.min(c.best, lapTime) : lapTime;
        }
        c.lapAt = w.t;
        c.missedLapAt = undefined;
        c.lap++;
        if (c.lap === laps + 1) {
          c.finished = w.t;
          if (!s.finishAt) s.finishAt = w.t + rules.finalSeconds;
          notice(w, p.id, "Về đích!");
        }
      }
      c.checkpoint = (c.checkpoint + 1) % n;
      c.approachedCheckpoint = undefined;
    }
    const last = (c.checkpoint + n - 1) % n;
    const local =
      (projected.index + projected.t - gate(last) + path.length) % path.length;
    const fraction =
      projected.distance < map.width * 0.65 && local < gate(1) + 0.15
        ? Math.min(0.995, local / gate(1))
        : 0;
    c.progress = c.lap === 0 ? 0 : (c.lap - 1) * n + last + fraction;
    if (!c.finished) pickup(w, c, p);
  }
  s.hazards = s.hazards.filter((h) => {
    if (h.until <= w.t || h.x < 0 || h.x > 1920 || h.y < 90 || h.y > 1060)
      return false;
    const moving = h.kind !== "banana" && h.kind !== "oil";
    if (h.kind === "homing") {
      const target = active
        .filter(
          (p) =>
            p.id !== h.owner &&
            Math.abs(angleDelta(Math.atan2(p.y - h.y, p.x - h.x), h.angle)) <
              1.35,
        )
        .sort(
          (a, b) =>
            Math.hypot(a.x - h.x, a.y - h.y) - Math.hypot(b.x - h.x, b.y - h.y),
        )[0];
      if (target)
        h.angle += clamp(
          angleDelta(Math.atan2(target.y - h.y, target.x - h.x), h.angle),
          -3 * dt,
          3 * dt,
        );
    }
    if (moving) {
      h.x += Math.cos(h.angle) * 535 * dt;
      h.y += Math.sin(h.angle) * 535 * dt;
    }
    const victim = active.find(
      (p) =>
        p.id !== h.owner &&
        Math.hypot(p.x - h.x, p.y - h.y) < 27 &&
        hit(
          w,
          p,
          h.kind === "freeze" ? 1.7 : h.kind === "oil" ? 0.95 : 0.65,
          h.kind === "oil"
            ? "Dầu trơn"
            : h.kind === "freeze"
              ? "Đóng băng"
              : "Trúng vật phẩm",
        ),
    );
    return !victim;
  });
  const order = ranks(w);
  for (const [i, c] of order.entries()) {
    if (w.t > 3 && i + 1 < c.rank) c.overtakes += c.rank - i - 1;
    c.rank = i + 1;
  }
  const leader = order[0];
  if (leader && leader.id !== s.leader) {
    if (s.leader !== -1 && w.t > 3) notice(w, leader.id, "Vươn lên dẫn đầu");
    s.leader = leader.id;
  }
  if (leader?.lap === laps && !s.finalLap) {
    s.finalLap = true;
    notice(w, leader.id, "FINAL LAP");
  }
  if (order.every((c) => c.finished) || (s.finishAt > 0 && w.t >= s.finishAt))
    w.done = true;
}
export const animalKart: Module = {
  id: "animal-kart",
  title: "Animal Kart Racing",
  description:
    "Đua 3 vòng, drift để tăng tốc và dùng vật phẩm để vượt đối thủ.",
  action: "ITEM",
  icon: "1f699",
  min: 2,
  max: 12,
  seconds: rules.seconds,
  playerCollision: false,
  init(w) {
    setupKart(w, "sunny");
  },
  move: drive,
  update,
  rank: (p, w) => -(w.kart?.cars[p.id].rank ?? 12),
};

export function kartBot(w: World, p: Body): Input {
  const s = w.kart!,
    map = trackById(s.map),
    path = courses[s.map],
    c = s.cars[p.id];
  if (c.finished || c.falling) return { x: 0, y: 0, action: false };
  const nearest = project(p.x, p.y, path);
  const expected = gate(c.checkpoint);
  const from = (nearest.index + path.length - expected) % path.length;
  const aim =
    from < path.length * 0.5
      ? (expected + path.length - 1) % path.length
      : Math.min(expected + 1, nearest.index + 3) % path.length;
  const index = c.lap === 0 ? (c.checkpoint === 0 ? 1 : aim) : aim;
  const target = path[index],
    diff = angleDelta(Math.atan2(target[1] - p.y, target[0] - p.x), c.angle);
  return {
    x: clamp(diff * 1.9, -1, 1),
    y: 0,
    gas: true,
    brake: Math.abs(diff) > 1.1 && c.speed > 125,
    drift: Math.abs(diff) > 0.35 && Math.abs(diff) < 1.3,
    action: !!c.item,
  };
}
