import {
  random,
  type Body,
  type Module,
  type World,
} from "../../packages/shared/model";

export const tagRules = {
  x: 885,
  y: 432,
  radius: 26,
  speed: 287,
  cooldown: 3,
  dash: 0.25,
};
export interface TagState {
  round: number;
  expires: number;
  armedAt?: number;
  restUntil: number;
  immune: Record<number, number>;
  scale: number;
  targetScale: number;
  shrinkAt: number;
  passes: Record<number, number>;
  event?: {
    at: number;
    kind: "pass" | "out";
    from: number;
    to: number;
    x: number;
    y: number;
  };
}

function arm(w: World, live: Body[]) {
  const s = w.tag!;
  const online = live.filter((p) => p.online);
  const pool = online.length ? online : live;
  w.holder = pool[Math.floor(random(w) * pool.length)].id;
  s.armedAt = w.t;
  s.expires = w.t + 10 + random(w) * 10;
  s.round++;
  s.immune = {};
}
function fence(p: Body, s: TagState) {
  const x = tagRules.x * s.scale - tagRules.radius;
  const y = tagRules.y * s.scale - tagRules.radius;
  p.x = Math.max(-x, Math.min(x, p.x));
  p.y = Math.max(-y, Math.min(y, p.y));
}
export const bombTag: Module = {
  id: "bomb-tag",
  title: "Bomb Tag",
  icon: "1f4a3",
  action: "DASH",
  description:
    "Chạm đối thủ để truyền bom. Khi bom nổ, chỉ người đang giữ bị loại.",
  min: 2,
  max: 12,
  seconds: 300,
  playerCollision: false,
  init(w) {
    w.tag = {
      round: 0,
      expires: 0,
      restUntil: 0,
      immune: {},
      scale: 1,
      targetScale: 1,
      shrinkAt: 0,
      passes: {},
    };
    w.players.forEach((p, i) => {
      const angle = (i * Math.PI * 2) / w.players.length;
      p.x = Math.cos(angle) * 670;
      p.y = Math.sin(angle) * 330;
    });
    arm(w, w.players);
  },
  move(p, input, w, dt) {
    p.cool = Math.max(0, p.cool - dt);
    if (!p.online) {
      p.vx = p.vy = p.dash = 0;
      return;
    }
    const len = Math.hypot(input.x, input.y);
    if (len > 0.05 && p.dash <= 0) {
      p.fx = input.x / len;
      p.fy = input.y / len;
    }
    if (input.action && p.cool < 1e-8) {
      p.cool = tagRules.cooldown;
      p.dash = tagRules.dash;
    }
    const speed = tagRules.speed * (w.holder === p.id ? 1.1 : 1);
    const dash = p.dash > 1e-8;
    p.vx = speed * (dash ? 2 * p.fx : input.x / Math.max(1, len));
    p.vy = speed * (dash ? 2 * p.fy : input.y / Math.max(1, len));
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.dash = Math.max(0, p.dash - dt);
    fence(p, w.tag!);
  },
  update(w, dt) {
    const s = w.tag!;
    const live = w.players.filter((p) => p.alive);
    if (live.length <= 1) {
      w.holder = -1;
      w.done = true;
      return;
    }
    if (w.t >= s.shrinkAt)
      s.scale = Math.max(s.targetScale, s.scale - dt * 0.12);
    let carrier = live.find((p) => p.id === w.holder);
    if (!carrier && w.t >= s.restUntil && live.length > 1) {
      arm(w, live);
      carrier = live.find((p) => p.id === w.holder);
    }
    let reassigned = false;
    if (carrier && !carrier.online && w.t < s.expires) {
      const next = live.find((p) => p.online && p.id !== carrier!.id);
      if (next) {
        w.holder = next.id;
        carrier = next;
        reassigned = true;
      }
    }
    if (carrier && w.t >= s.expires) {
      carrier.alive = false;
      carrier.outAt = w.t;
      s.event = {
        at: w.t,
        kind: "out",
        from: carrier.id,
        to: -1,
        x: carrier.x,
        y: carrier.y,
      };
      w.holder = -1;
      s.restUntil = w.t + 2;
      s.targetScale =
        0.53 +
        0.47 *
          Math.max(0, (live.length - 3) / Math.max(1, w.players.length - 2));
      s.shrinkAt = w.t + 0.8;
      if (live.length === 2) w.done = true;
      return;
    }
    const contact =
      !reassigned &&
      carrier &&
      live
        .filter(
          (p) => p !== carrier && p.online && w.t >= (s.immune[p.id] ?? 0),
        )
        .map((p) => ({
          p,
          distance: Math.hypot(p.x - carrier!.x, p.y - carrier!.y),
        }))
        .filter(({ distance }) => distance <= 2 * tagRules.radius)
        .sort((a, b) => a.distance - b.distance || a.p.id - b.p.id)[0];
    if (carrier && contact) {
      const next = contact.p;
      s.passes[carrier.id] = (s.passes[carrier.id] ?? 0) + 1;
      s.event = {
        at: w.t,
        kind: "pass",
        from: carrier.id,
        to: next.id,
        x: carrier.x,
        y: carrier.y,
      };
      s.immune[carrier.id] = w.t + 1;
      w.holder = next.id;
    }
    for (let i = 0; i < live.length; i++)
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i],
          b = live[j];
        const dx = b.x - a.x,
          dy = b.y - a.y;
        const d = Math.hypot(dx, dy),
          overlap = 2 * tagRules.radius - d;
        if (overlap <= 0) continue;
        const x = d ? dx / d : 1,
          y = d ? dy / d : 0;
        a.x -= (x * overlap) / 2;
        a.y -= (y * overlap) / 2;
        b.x += (x * overlap) / 2;
        b.y += (y * overlap) / 2;
      }
    live.forEach((p) => fence(p, s));
  },
  rank: (p, w) => (p.alive ? w.limit + 1 : p.outAt),
};
