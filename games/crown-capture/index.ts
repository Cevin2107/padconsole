import {
  dist,
  random,
  type Body,
  type Input,
  type Module,
  type World,
} from "../../packages/shared/model";
import { crownVenue, crownWalls, crownZones, type Field } from "./maps";

type Point = { x: number; y: number };
const items = [
  "Tăng tốc",
  "Khiên",
  "Găng đấm",
  "Vỏ chuối",
  "Cầu băng",
  "Giày bật",
] as const;
type Item = (typeof items)[number];
type Fighter = {
  punch: number;
  charge?: number;
  queued?: number;
  guard: number;
  stun: number;
  pickup: number;
  held: number;
  longest: number;
  steals: number;
  hits: number;
  worst: number;
  lost: number;
  slow: number;
  jump: number;
  item?: Item;
};
type Crown = Point & {
  vx: number;
  vy: number;
  flight: number;
  ready: number;
  streak: number;
  previous: number;
};
export type CrownState = Field & {
  fighters: Record<number, Fighter>;
  crown: Crown;
  supply: (Point & { item: Item })[];
  traps: (Point & { owner: number; expiry: number; ice: boolean })[];
  supplyAt: number;
  event?: Point & {
    id: number;
    kind: "take" | "hit" | "heavy" | "streak" | "drop";
    at: number;
  };
};
const radius = 21;
const botDirections = Array.from({ length: 16 }, (_, i) => {
  const angle = (i * Math.PI) / 8;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});
const clamp = (n: number, low: number, high: number) =>
  Math.min(high, Math.max(low, n));
export const frenzy = (w: World) => w.t >= w.limit - 20;
const fighter = (w: World, id: number) => w.capture!.fighters[id];
const rank = (p: Body, w: World) =>
  p.score * 10000 + Math.round(fighter(w, p.id).held * 60);
const event = (
  w: World,
  point: Point,
  kind: NonNullable<CrownState["event"]>["kind"],
) => {
  const s = w.capture!;
  s.event = {
    x: point.x,
    y: point.y,
    id: (s.event?.id ?? 0) + 1,
    kind,
    at: w.t,
  };
};

export function setupCapture(w: World, map?: string) {
  const scale = 0.83 + Math.min(10, Math.max(0, w.players.length - 2)) * 0.021;
  const s: CrownState = {
    map: crownVenue(map).id,
    width: 490 * scale,
    depth: 362 * scale,
    crown: {
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      flight: 0,
      ready: 0,
      streak: 0,
      previous: -1,
    },
    fighters: {},
    supply: [],
    traps: [],
    supplyAt: 10,
  };
  w.capture = s;
  const spawn = s.depth * 0.86;
  w.players.forEach((p, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / w.players.length;
    Object.assign(p, {
      x: Math.cos(angle) * spawn,
      y: Math.sin(angle) * spawn,
      fx: -Math.cos(angle),
      fy: -Math.sin(angle),
    });
    s.fighters[p.id] = {
      punch: 0,
      guard: 0,
      stun: 0,
      pickup: 0,
      held: 0,
      longest: 0,
      steals: 0,
      hits: 0,
      worst: 1,
      lost: 0,
      slow: 0,
      jump: 0,
    };
  });
}

function blocked(
  point: Point,
  wall: ReturnType<typeof crownWalls>[number],
  margin: number,
) {
  return (
    Math.abs(point.x - wall.x) < wall.w / 2 + margin &&
    Math.abs(point.y - wall.y) < wall.d / 2 + margin
  );
}
function confine(
  p: Point & { vx: number; vy: number },
  s: CrownState,
  t: number,
  margin: number,
  jump = false,
) {
  p.x = clamp(p.x, -s.width + margin, s.width - margin);
  p.y = clamp(p.y, -s.depth + margin, s.depth - margin);
  if (jump) return;
  for (const wall of crownWalls(s, t)) {
    if (!blocked(p, wall, margin)) continue;
    const dx = p.x - wall.x,
      dy = p.y - wall.y;
    const x = wall.w / 2 + margin,
      y = wall.d / 2 + margin;
    if (x - Math.abs(dx) < y - Math.abs(dy)) {
      p.x = wall.x + (Math.sign(dx) || 1) * x;
      p.vx = 0;
    } else {
      p.y = wall.y + (Math.sign(dy) || 1) * y;
      p.vy = 0;
    }
  }
}
function drop(w: World, p: Body, vx = 0, vy = 0) {
  const c = w.capture!.crown;
  Object.assign(c, {
    x: p.x,
    y: p.y,
    vx,
    vy,
    flight: vx || vy ? 0.28 : 0,
    ready: w.t + (vx || vy ? 0.28 : 0),
    previous: p.id,
    streak: 0,
  });
  w.holder = -1;
  const f = fighter(w, p.id);
  f.pickup = w.t + 0.8;
  f.lost++;
  event(w, c, "drop");
}
function stun(w: World, p: Body, seconds: number) {
  const f = fighter(w, p.id);
  if (w.t < f.guard) return false;
  f.stun = w.t + seconds;
  f.guard = f.stun + 0.65;
  f.charge = f.queued = undefined;
  p.dash = 0;
  return true;
}
function attack(w: World, p: Body, charge: number) {
  const s = w.capture!,
    f = fighter(w, p.id);
  const heavy = charge >= 0.35;
  f.punch = w.t + (heavy ? 2.65 : 1.8);
  p.hit = w.t;
  const power = (heavy ? 510 : 310) + (p.heavy ? 190 : 0);
  p.heavy = 0;
  const walls = crownWalls(s, w.t);
  for (const q of w.players) {
    const reach = dist(p, q);
    if (
      q === p ||
      !q.online ||
      reach > (heavy ? 116 : 84) ||
      (q.x - p.x) * p.fx + (q.y - p.y) * p.fy < reach * 0.49
    )
      continue;
    if (
      [0.25, 0.5, 0.75].some((k) =>
        walls.some((wall) =>
          blocked(
            { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k },
            wall,
            0,
          ),
        ),
      )
    )
      continue;
    if (q.shield) {
      q.shield = false;
      continue;
    }
    f.hits++;
    event(w, q, heavy ? "heavy" : "hit");
    if (stun(w, q, heavy ? 0.42 : 0.24)) {
      q.vx = p.fx * power;
      q.vy = p.fy * power;
    }
    if (w.holder === q.id && w.t >= s.crown.ready)
      drop(w, q, p.fx * 390, p.fy * 390);
  }
}
function useItem(w: World, p: Body, f: Fighter) {
  switch (f.item) {
    case "Tăng tốc":
      p.boost = 4.5;
      break;
    case "Khiên":
      p.shield = true;
      break;
    case "Găng đấm":
      p.heavy = 1;
      break;
    case "Vỏ chuối":
    case "Cầu băng":
      w.capture!.traps.push({
        x: p.x,
        y: p.y,
        owner: p.id,
        expiry: w.t + 7,
        ice: f.item === "Cầu băng",
      });
      break;
    case "Giày bật":
      f.jump = w.t + 0.42;
      p.dash = 0.34;
      break;
  }
  f.item = undefined;
}
function move(p: Body, input: Input, w: World, dt: number) {
  const s = w.capture!,
    f = fighter(w, p.id);
  if (!p.online) {
    p.vx = p.vy = p.dash = 0;
    f.charge = f.queued = undefined;
    return;
  }
  p.cool = Math.max(0, p.cool - dt);
  p.dash = Math.max(0, p.dash - dt);
  p.boost = Math.max(0, p.boost - dt);
  const length = Math.hypot(input.x, input.y),
    stunned = w.t < f.stun;
  const onZone = crownZones(s, w.t).some(
    (zone) => zone.active && dist(zone, p) < zone.radius,
  );
  if (length > 0.08 && !p.dash && !stunned) {
    p.fx = input.x / length;
    p.fy = input.y / length;
  }
  if (!stunned) {
    if (input.giftItem) useItem(w, p, f);
    if (input.kitchenDash && p.cool === 0 && f.charge === undefined) {
      p.dash = 0.25;
      p.cool = 3;
    }
    if (w.t >= f.punch && !p.dash && (input.drift || input.kitchenThrow))
      f.charge ??= w.t;
    if (f.charge !== undefined && !input.drift) {
      f.queued = Math.min(0.7, w.t - f.charge);
      f.charge = undefined;
    }
    if (onZone && s.map === "toy" && !p.dash && w.t >= f.jump) {
      f.jump = w.t + 0.38;
      p.dash = 0.3;
    }
    const speed =
      247 *
      (w.holder === p.id ? 0.92 : 1) *
      (f.charge !== undefined ? 0.6 : 1) *
      (p.boost ? 1.32 : 1) *
      (w.t < f.slow || (onZone && s.map === "desert") ? 0.58 : 1);
    const a = 1 - Math.exp(-dt * (s.map === "frozen" ? 3.3 : 11));
    p.vx = p.dash
      ? p.fx * 650
      : p.vx + ((input.x / Math.max(1, length)) * speed - p.vx) * a;
    p.vy = p.dash
      ? p.fy * 650
      : p.vy + ((input.y / Math.max(1, length)) * speed - p.vy) * a;
    if (onZone && s.map === "lava" && stun(w, p, 0.28)) {
      const zone = crownZones(s, w.t).find((z) => dist(z, p) < z.radius)!;
      const d = Math.max(1, dist(zone, p));
      p.vx = ((p.x - zone.x) / d) * 380;
      p.vy = ((p.y - zone.y) / d) * 380;
    }
  } else {
    p.vx *= Math.exp(-3 * dt);
    p.vy *= Math.exp(-3 * dt);
  }
  p.x += (p.vx + (s.map === "pirate" ? 58 * Math.sin(w.t * 1.1) : 0)) * dt;
  p.y += p.vy * dt;
  confine(p, s, w.t, radius, f.jump > w.t && p.dash > 0);
}

function update(w: World, dt: number) {
  const s = w.capture!,
    c = s.crown;
  const live = w.players.filter((p) => p.online);
  const owner = w.players.find((p) => p.id === w.holder);
  if (owner && !owner.online) drop(w, owner);
  for (let i = 0; i < live.length; i++) {
    const p = live[i],
      f = fighter(w, p.id);
    for (const q of live.slice(i + 1)) {
      const d = dist(p, q);
      if (d >= radius * 2) continue;
      const push = (radius * 2 - d) * 0.48;
      const x = d ? (q.x - p.x) / d : 1,
        y = d ? (q.y - p.y) / d : 0;
      p.x -= x * push;
      p.y -= y * push;
      q.x += x * push;
      q.y += y * push;
    }
    if (f.queued !== undefined) {
      attack(w, p, f.queued);
      f.queued = undefined;
    }
  }
  for (const p of live) {
    const f = fighter(w, p.id);
    confine(p, s, w.t, radius, f.jump > w.t && p.dash > 0);
    const index = s.supply.findIndex((item) => dist(p, item) < 33);
    if (index >= 0 && !f.item) f.item = s.supply.splice(index, 1)[0].item;
  }
  s.traps = s.traps.filter((trap) => {
    const victims = live.filter(
      (p) => p.id !== trap.owner && dist(p, trap) < (trap.ice ? 65 : 30),
    );
    for (const p of victims) {
      if (trap.ice) fighter(w, p.id).slow = w.t + 0.65;
      else stun(w, p, 0.36);
    }
    return trap.expiry > w.t && (trap.ice || !victims.length);
  });
  if (w.t >= s.supplyAt) {
    s.supplyAt += 12;
    s.supply = [-1, 1].map((side) => ({
      x: side * s.width * 0.68,
      y: 0,
      item: items[Math.floor(random(w) * items.length)],
    }));
  }
  const holder = live.find((p) => p.id === w.holder);
  if (holder) {
    const f = fighter(w, holder.id);
    const before = Math.min(w.limit, w.t - dt),
      now = Math.min(w.limit, w.t);
    const step = Math.max(0, now - before),
      old = c.streak;
    c.streak += step;
    f.held += step;
    f.longest = Math.max(f.longest, c.streak);
    for (
      let second = Math.floor(old + 1e-7) + 1;
      second <= Math.floor(c.streak + 1e-7);
      second++
    ) {
      holder.score += now - c.streak + second >= w.limit - 20 - 1e-7 ? 2 : 1;
      if (second === 10 || second === 20) {
        holder.score += second === 10 ? 2 : 5;
        event(w, holder, "streak");
      }
    }
  } else {
    const travel = Math.min(dt, c.flight);
    c.flight -= travel;
    c.x += c.vx * travel;
    c.y += c.vy * travel;
    if (
      !Number.isFinite(c.x + c.y) ||
      Math.abs(c.x) > s.width + 50 ||
      Math.abs(c.y) > s.depth + 50
    ) {
      Object.assign(c, { x: 0, y: 0, vx: 0, vy: 0, flight: 0, ready: w.t });
    }
    confine(c, s, w.t, 12);
    const next =
      w.t >= c.ready &&
      live
        .filter((p) => w.t >= fighter(w, p.id).pickup && dist(p, c) < 39)
        .sort((a, b) => dist(a, c) - dist(b, c) || a.id - b.id)[0];
    if (next) {
      if (c.previous >= 0 && c.previous !== next.id)
        fighter(w, next.id).steals++;
      w.holder = next.id;
      c.ready = w.t + 1;
      event(w, next, "take");
    }
  }
  if (w.t >= w.limit - 1e-7) {
    w.t = w.limit;
    w.done = true;
  }
  const ranking = live.map((p) => rank(p, w));
  for (const p of live) {
    const f = fighter(w, p.id);
    f.worst = Math.max(
      f.worst,
      1 + ranking.filter((value) => value > rank(p, w)).length,
    );
  }
}

export const crownCapture: Module = {
  id: "crown-capture",
  title: "Crown Capture",
  description:
    "Tranh giành vương miện trong đấu trường 3D. Giữ lâu nhất để ghi điểm.",
  icon: "1f451",
  action: "ĐẤM",
  min: 2,
  max: 12,
  seconds: 120,
  playerCollision: false,
  init: setupCapture,
  move,
  update,
  rank,
};
export function captureResults(w: World) {
  const players = [...w.players].sort((a, b) => rank(b, w) - rank(a, w));
  return players.map((p) => {
    const f = fighter(w, p.id),
      place = players.findIndex((q) => rank(q, w) === rank(p, w)) + 1;
    return {
      id: p.id,
      score: p.score,
      place,
      held: f.held,
      longest: f.longest,
      steals: f.steals,
      hits: f.hits,
      comeback: f.worst - place,
    };
  });
}
export function captureHud(w: World, id: number) {
  const p = w.players.find((p) => p.id === id)!,
    f = fighter(w, id);
  return {
    score: p.score,
    place: 1 + w.players.filter((q) => rank(q, w) > rank(p, w)).length,
    owner: w.players.find((q) => q.id === w.holder)?.name,
    carrying: w.holder === id,
    streak: w.capture!.crown.streak,
    punch: Math.max(0, f.punch - w.t),
    dash: p.cool,
    item: f.item,
    lost: f.lost,
    time: Math.max(0, Math.ceil(w.limit - w.t)),
  };
}
export type CaptureHud = ReturnType<typeof captureHud>;

export function captureBot(w: World, p: Body): Input {
  const s = w.capture!,
    f = fighter(w, p.id);
  const holder = w.players.find((q) => q.id === w.holder);
  let rival: Body | undefined;
  let rivalDistance = Infinity;
  for (const q of w.players) {
    if (q === p || !q.online) continue;
    const distance = dist(p, q);
    if (distance < rivalDistance) {
      rival = q;
      rivalDistance = distance;
    }
  }
  const goal =
    holder === p && rival
      ? {
          x: clamp(p.x + (p.x - rival.x), -s.width + 38, s.width - 38),
          y: clamp(p.y + (p.y - rival.y), -s.depth + 38, s.depth - 38),
        }
      : (holder ?? s.crown);
  const walls = crownWalls(s, w.t);
  let best = -Infinity,
    x = p.fx,
    y = p.fy;
  for (const { x: dx, y: dy } of botDirections) {
    const next = { x: p.x + dx * 70, y: p.y + dy * 70 };
    const middle = { x: p.x + dx * 34, y: p.y + dy * 34 };
    const obstacle = walls.some(
      (wall) =>
        blocked(middle, wall, radius + 3) || blocked(next, wall, radius + 3),
    );
    const value =
      -dist(next, goal) -
      (obstacle ? 170 : 0) -
      (Math.abs(next.x) > s.width - radius ||
      Math.abs(next.y) > s.depth - radius
        ? 150
        : 0) +
      (dx * p.fx + dy * p.fy) * 13 +
      (holder === p && rival ? dist(next, rival) * 0.44 : 0);
    if (value > best) {
      best = value;
      x = dx;
      y = dy;
    }
  }
  const near = !!holder && holder !== p && dist(holder, p) < 81;
  if (near && holder) {
    const d = Math.max(1, dist(p, holder));
    x = (holder.x - p.x) / d;
    y = (holder.y - p.y) / d;
  }
  return {
    x,
    y,
    action: false,
    kitchenThrow: near && w.t >= f.punch,
    kitchenDash: !near && rivalDistance < 220 && best > -390,
    giftItem: !!f.item,
  };
}
