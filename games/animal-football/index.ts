import {
  neutral,
  random,
  type Body,
  type Input,
  type Module,
  type World,
} from "../../packages/shared/model";
import { footballRules as r, stadium, type FootballMode } from "./config";
export type Team = 0 | 1;
export interface FootballSetup {
  teams: Record<number, Team>;
  stadium?: string;
  mode: FootballMode;
  replay: boolean;
}
export const fieldSkills = {
  strike: { name: "SÚT SẤM", icon: "ϟ", color: 0xffd169 },
  burst: { name: "BỨT TỐC", icon: "»", color: 0x72ebd0 },
  raid: { name: "CƯỚP BÓNG", icon: "◎", color: 0xb6a1ff },
} as const;
export type FieldSkill = keyof typeof fieldSkills;
export interface FootballPlayer {
  skill?: FieldSkill;
  skillHeld?: boolean;
  skillBoost?: number;
  skillReach?: number;
  acquiredAt?: number;
  team: Team;
  stamina: number;
  charge: number;
  held: boolean;
  tackle: number;
  stun: number;
  goals: number;
  assists: number;
  steals: number;
  distance: number;
  passes: number;
  shots: number;
  onTarget: number;
  call: number;
}
type Ball = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: number;
  last: number;
  passer: number;
  lock: number;
  r: number;
  shot: boolean;
};
const chaos = [
  "Giant Ball",
  "Mini Ball",
  "Double Ball",
  "Speed Fever",
  "Slippery Field",
  "Moving Goal",
  "Super Kick",
] as const;
type Frame = {
  players: { id: number; x: number; y: number }[];
  balls: { x: number; y: number; r: number }[];
};
export interface FootballState {
  skillDrops?: { x: number; y: number; kind: FieldSkill; until: number }[];
  nextSkillWave?: number;
  skillWave?: number;
  setup: FootballSetup;
  x: number;
  y: number;
  goal: number;
  goalY: number;
  players: Record<number, FootballPlayer>;
  balls: Ball[];
  score: [number, number];
  elapsed: number;
  overtime: boolean;
  celebration: number;
  kickoff: Team;
  event?: { label: string; id: number; at: number; team?: Team };
  chaos?: (typeof chaos)[number];
  chaosAt: number;
  chaosUntil: number;
  pending?: (typeof chaos)[number];
  replay?: Frame[];
  replayAt: number;
  finished: boolean;
}
export type FootballHud = {
  team: Team;
  holding: boolean;
  stamina: number;
  charge: number;
  cool: number;
  score: [number, number];
  remaining: number;
  label?: string;
  skill?: FieldSkill;
  acquiredAt?: number;
};
const history = new WeakMap<World, Frame[]>();
const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
const magnitude = (p: { vx: number; vy: number }) => Math.hypot(p.vx, p.vy);
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);
const ball = (x = 0, y = 0): Ball => ({
  x,
  y,
  vx: 0,
  vy: 0,
  owner: -1,
  last: -1,
  passer: -1,
  lock: 0,
  r: r.ball,
  shot: false,
});
export function balancedTeams(ids: number[]): Record<number, Team> {
  return Object.fromEntries(ids.map((id, i) => [id, (i % 2) as Team]));
}
export function setupFootball(w: World, setup: FootballSetup) {
  const size =
    w.players.length <= 3
      ? 0
      : w.players.length <= 5
        ? 1
        : w.players.length <= 8
          ? 2
          : 3;
  w.football = {
    setup,
    x: [610, 704, 775, 837][size],
    y: [320, 348, 382, 405][size],
    goal: [100, 116, 129, 143][size],
    goalY: 0,
    players: Object.fromEntries(
      w.players.map((p) => [
        p.id,
        {
          team: setup.teams[p.id] ?? 0,
          stamina: 1,
          charge: 0,
          held: false,
          tackle: 0,
          stun: 0,
          goals: 0,
          assists: 0,
          steals: 0,
          distance: 0,
          passes: 0,
          shots: 0,
          onTarget: 0,
          call: 0,
        },
      ]),
    ),
    balls: [],
    score: [0, 0],
    elapsed: 0,
    overtime: false,
    celebration: 0,
    kickoff: 0,
    chaosAt: 14,
    chaosUntil: 0,
    replayAt: 0,
    finished: false,
  };
  history.set(w, []);
  kickoff(w);
}
function kickoff(w: World) {
  const f = w.football!;
  for (const team of [0, 1] as const) {
    const members = w.players.filter((p) => f.players[p.id].team === team);
    members.forEach((p, i) => {
      const dir = team === 0 ? 1 : -1;
      p.x = -dir * (i === 0 ? 105 : f.x * (i % 3 === 1 ? 0.64 : 0.4));
      p.y =
        i === 0
          ? 0
          : (i - 1 - (members.length - 2) / 2) * Math.min(135, f.y * 0.43);
      p.vx = p.vy = 0;
      p.fx = dir;
      p.fy = 0;
      p.cool = 0;
      Object.assign(f.players[p.id], {
        charge: 0,
        held: false,
        tackle: 0,
        stun: 0,
      });
    });
  }
  f.balls = [ball(f.kickoff === 0 ? -60 : 60)];
  f.goalY = 0;
  f.chaos = undefined;
  f.event = { label: "KICK OFF", id: -1, at: w.t };
  f.replay = undefined;
  history.set(w, []);
}
const holding = (f: FootballState, id: number) =>
  f.balls.find((b) => b.owner === id);
function kick(w: World, p: Body, b: Ball, pass: boolean, charge: number) {
  const f = w.football!,
    a = f.players[p.id];
  const perfect = !pass && charge >= 0.64 && charge <= 0.75;
  let x = p.fx,
    y = p.fy;
  if (pass) {
    const choices = w.players
      .filter(
        (v) =>
          v.id !== p.id &&
          v.online &&
          v.alive &&
          f.players[v.id].team === a.team,
      )
      .map((v) => {
        const d = dist(v, p) || 1;
        return { v, d, dot: ((v.x - p.x) * x + (v.y - p.y) * y) / d };
      })
      .filter((v) => v.dot > 0.35 && v.d < 850)
      .sort(
        (a, b) =>
          (b.dot - a.dot) * 500 +
          (a.d - b.d) +
          (f.players[b.v.id].call - f.players[a.v.id].call) * 20,
      );
    if (choices[0]) {
      const { v, d } = choices[0];
      x = (v.x - p.x) / d;
      y = (v.y - p.y) / d;
    }
    a.passes++;
    b.passer = p.id;
  } else a.shots++;
  const speed =
    (pass
      ? 650
      : 490 + 700 * clamp(charge / r.charge, 0, 1) + (perfect ? 95 : 0)) *
    (f.chaos === "Super Kick" ? 1.3 : 1) *
    (!pass && a.skillBoost === -1 ? 1.48 : 1);
  const thunder = !pass && a.skillBoost === -1;
  if (thunder) a.skillBoost = 0;
  b.vx = x * speed;
  b.vy = y * speed;
  b.owner = -1;
  b.last = p.id;
  b.lock = w.t + 0.23;
  b.shot = !pass;
  f.event = {
    label: pass
      ? "CHUYỀN BÓNG"
      : thunder
        ? "SÚT SẤM!"
        : perfect
          ? "PERFECT SHOT!"
          : "SÚT BÓNG",
    id: p.id,
    at: w.t,
    team: a.team,
  };
}
function move(p: Body, input: Input, w: World, dt: number) {
  const f = w.football!,
    a = f.players[p.id];
  if (f.celebration || !p.online) {
    p.vx = p.vy = 0;
    a.held = false;
    a.charge = 0;
    return;
  }
  p.cool = Math.max(0, p.cool - dt);
  const length = Math.hypot(input.x, input.y),
    possess = holding(f, p.id);
  if (length > 0.07 && !a.tackle) {
    p.fx = input.x / length;
    p.fy = input.y / length;
  }
  if (
    input.footballSkill &&
    !a.skillHeld &&
    a.skill &&
    (a.skill !== "strike" || possess)
  ) {
    const kind = a.skill;
    a.skill = undefined;
    if (kind === "strike") a.skillBoost = -1;
    if (kind === "burst") {
      a.stamina = 1;
      a.skillBoost = w.t + 3;
    }
    if (kind === "raid") {
      a.tackle = 0.42;
      a.skillReach = w.t + 0.42;
      p.cool = r.cooldown;
    }
    f.event = {
      label: fieldSkills[kind].name,
      id: p.id,
      at: w.t,
      team: a.team,
    };
  }
  a.skillHeld = !!input.footballSkill;
  const press = !!input.shoot;
  if (input.cancelShot) {
    a.charge = 0;
    a.held = false;
  }
  if (possess && press) a.charge = Math.min(r.charge, a.charge + dt);
  if (possess && !press && a.held && a.charge > 0)
    kick(w, p, possess, false, a.charge);
  else if (possess && input.quickShot) kick(w, p, possess, false, dt);
  if (!possess && (press || input.quickShot) && !a.held && p.cool <= 1e-6) {
    p.cool = r.cooldown;
    a.tackle = r.tackle;
  }
  a.held = press;
  if (!press || !possess) a.charge = 0;
  if (input.action) {
    const owned = holding(f, p.id);
    if (owned) {
      kick(w, p, owned, true, 0);
      a.charge = 0;
    } else a.call = w.t + 0.8;
  }
  const sprint = !!input.sprint && length > 0.1 && a.stamina > 0.025;
  a.stamina = clamp(a.stamina + dt * (sprint ? -0.34 : 0.21), 0, 1);
  const speed =
    r.speed *
    (sprint ? (possess ? 1.2 : 1.46) : 1) *
    (possess ? 0.8 : 1) *
    ((a.skillBoost ?? 0) > w.t ? 1.44 : 1) *
    (a.charge ? 0.76 : 1) *
    (f.chaos === "Speed Fever" ? 1.26 : 1);
  const pre = a.tackle;
  a.tackle = Math.max(0, a.tackle - dt);
  if (pre && a.tackle === 0) a.stun = w.t + 0.16;
  const grip =
    1 -
    Math.exp(
      -dt * (f.chaos === "Slippery Field" ? 3 : stadium(f.setup.stadium).grip),
    );
  if (pre) {
    p.vx = p.fx * 525;
    p.vy = p.fy * 525;
  } else {
    const mult = a.stun > w.t ? 0.48 : 1;
    p.vx += ((input.x / Math.max(1, length)) * speed * mult - p.vx) * grip;
    p.vy += ((input.y / Math.max(1, length)) * speed * mult - p.vy) * grip;
  }
  const x = p.x,
    y = p.y;
  p.x = clamp(p.x + p.vx * dt, -f.x + r.radius, f.x - r.radius);
  p.y = clamp(p.y + p.vy * dt, -f.y + r.radius, f.y - r.radius);
  a.distance += Math.hypot(x - p.x, y - p.y);
}
function goal(w: World, b: Ball, team: Team) {
  const f = w.football!;
  if (f.celebration) return;
  f.score[team]++;
  const level = f.score[team] === f.score[1 - team];
  const scorer = f.players[b.last];
  if (scorer?.team === team) {
    scorer.goals++;
    if (b.shot) scorer.onTarget++;
  }
  const assist = f.players[b.passer];
  if (assist?.team === team && b.passer !== b.last) assist.assists++;
  f.event = {
    label:
      f.overtime || f.setup.mode === "golden"
        ? "GOLDEN GOAL!"
        : scorer?.goals === 3
          ? "HAT-TRICK!"
          : f.elapsed >= r.duration - 30
            ? "LAST MINUTE GOAL!"
            : level
              ? "COMEBACK!"
              : "GOAL!",
    id: b.last,
    team,
    at: w.t,
  };
  f.celebration = w.t + r.celebration;
  f.kickoff = (1 - team) as Team;
  f.finished =
    f.overtime ||
    f.setup.mode === "golden" ||
    (f.setup.mode === "five" && f.score[team] >= 5);
  const frames = history.get(w);
  if (f.setup.replay && frames && frames.length >= 12) {
    f.replay = frames.slice();
    f.replayAt = f.celebration;
    f.celebration += 3;
  }
}
function update(w: World, dt: number) {
  const f = w.football!;
  if (f.celebration) {
    if (w.t < f.celebration) return;
    f.celebration = 0;
    if (f.finished) {
      w.done = true;
      return;
    }
    kickoff(w);
    return;
  }
  f.elapsed += dt;
  const duration = f.overtime ? r.duration + r.overtime : r.duration;
  if (f.elapsed >= duration) {
    if (!f.overtime && f.score[0] === f.score[1]) {
      f.overtime = true;
      kickoff(w);
      f.event = { label: "OVERTIME · GOLDEN GOAL", id: -1, at: w.t };
    } else {
      w.done = true;
      return;
    }
  }
  if (f.setup.mode === "chaos") {
    if (!f.pending && !f.chaos && f.elapsed >= f.chaosAt) {
      f.pending = chaos[Math.floor(random(w) * chaos.length)];
      f.event = { label: "Tiếp theo: " + f.pending, id: -1, at: w.t };
      f.chaosUntil = f.elapsed + 2;
    }
    if (f.pending && f.elapsed >= f.chaosUntil) {
      f.chaos = f.pending;
      f.pending = undefined;
      f.chaosUntil = f.elapsed + 8 + random(w) * 4;
      if (f.chaos === "Double Ball") f.balls.push(ball(0, 72));
    }
    if (f.chaos && f.elapsed >= f.chaosUntil) {
      f.chaos = undefined;
      f.chaosAt = f.elapsed + 14;
      f.balls = f.balls.slice(0, 1);
    }
  }
  f.goalY = f.chaos === "Moving Goal" ? Math.sin(w.t * 1.7) * 76 : 0;
  const live = w.players.filter((p) => p.alive && p.online);
  const drops = (f.skillDrops ??= []);
  if (f.elapsed >= (f.nextSkillWave ?? 8)) {
    const wave = f.skillWave ?? 0;
    const order = ["burst", "raid", "strike"] as const;
    const side = wave % 2 ? -1 : 1;
    for (const [index, x] of [-f.x * 0.38, f.x * 0.38].entries())
      drops.push({
        x,
        y: side * (index ? -1 : 1) * f.y * 0.53,
        kind: order[(wave + index) % 3],
        until: w.t + 17,
      });
    f.nextSkillWave = f.elapsed + 19;
    f.skillWave = wave + 1;
    f.event = { label: "KỸ NĂNG XUẤT HIỆN", id: -1, at: w.t };
  }
  f.skillDrops = drops.filter((drop) => {
    if (drop.until <= w.t) return false;
    const picker = live
      .filter(
        (p) =>
          !f.players[p.id].skill &&
          f.players[p.id].skillBoost !== -1 &&
          dist(p, drop) < 43,
      )
      .sort((a, b) => dist(a, drop) - dist(b, drop) || a.id - b.id)[0];
    if (!picker) return true;
    const player = f.players[picker.id];
    player.skill = drop.kind;
    player.acquiredAt = w.t;
    f.event = {
      label: "ĐÃ NHẶT " + fieldSkills[drop.kind].name,
      id: picker.id,
      at: w.t,
      team: player.team,
    };
    return false;
  });
  for (let i = 0; i < live.length; i++)
    for (let j = i + 1; j < live.length; j++) {
      const a = live[i],
        b = live[j],
        d = dist(a, b);
      if (d >= 2 * r.radius) continue;
      const x = d ? (b.x - a.x) / d : 1,
        y = d ? (b.y - a.y) / d : 0,
        push = (2 * r.radius - d) * 0.47;
      a.x = clamp(a.x - x * push, -f.x + r.radius, f.x - r.radius);
      a.y = clamp(a.y - y * push, -f.y + r.radius, f.y - r.radius);
      b.x = clamp(b.x + x * push, -f.x + r.radius, f.x - r.radius);
      b.y = clamp(b.y + y * push, -f.y + r.radius, f.y - r.radius);
    }
  for (const b of f.balls) {
    b.r = f.chaos === "Giant Ball" ? 28 : f.chaos === "Mini Ball" ? 8 : r.ball;
    let owner = live.find((p) => p.id === b.owner);
    if (!owner) b.owner = -1;
    const eligible = live
      .filter(
        (p) =>
          p.id !== b.owner &&
          !holding(f, p.id) &&
          (!owner || f.players[p.id].team !== f.players[owner.id].team) &&
          (owner
            ? w.t >= b.lock &&
              (f.players[p.id].tackle > 0
                ? Math.min(dist(p, b), dist(p, owner)) <
                  ((f.players[p.id].skillReach ?? 0) > w.t ? 118 : 73)
                : dist(p, b) < 30 && dist(p, owner) < 64)
            : dist(p, b) < (f.players[p.id].tackle ? 66 : 36)) &&
          (w.t >= b.lock || p.id !== b.last),
      )
      .sort(
        (a, c) =>
          Number(!!f.players[c.id].tackle) - Number(!!f.players[a.id].tackle) ||
          dist(a, b) - dist(c, b) ||
          a.id - c.id,
      );
    const contact = eligible[0];
    if (
      contact &&
      (magnitude(b) < 440 || f.players[contact.id].tackle || owner)
    ) {
      if (
        owner ||
        (b.last >= 0 && f.players[b.last].team !== f.players[contact.id].team)
      )
        f.players[contact.id].steals++;
      if (b.shot && b.last >= 0 && Math.abs(contact.x) > f.x * 0.7) {
        f.players[b.last].onTarget++;
        f.event = { label: "GREAT SAVE!", id: contact.id, at: w.t };
      } else if (
        b.passer >= 0 &&
        b.passer !== contact.id &&
        f.players[b.passer].team === f.players[contact.id].team
      )
        f.event = { label: "NICE PASS!", id: b.passer, at: w.t };
      f.players[contact.id].tackle = 0;
      if (
        b.passer >= 0 &&
        f.players[b.passer].team !== f.players[contact.id].team
      )
        b.passer = -1;
      if (owner) {
        b.lock = w.t + 0.42;
        f.players[owner.id].stun = w.t + 0.23;
        f.players[owner.id].charge = 0;
        f.event = {
          label: "CƯỚP BÓNG!",
          id: contact.id,
          at: w.t,
          team: f.players[contact.id].team,
        };
      }
      b.owner = contact.id;
      b.last = contact.id;
      owner = contact;
      b.shot = false;
    } else if (contact && !owner) {
      const d = dist(contact, b) || 1,
        nx = (b.x - contact.x) / d,
        ny = (b.y - contact.y) / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx -= 1.45 * dot * nx;
        b.vy -= 1.45 * dot * ny;
        if (b.shot && b.last >= 0 && Math.abs(contact.x) > f.x * 0.7) {
          f.players[b.last].onTarget++;
          f.players[contact.id].steals++;
          f.event = { label: "GREAT SAVE!", id: contact.id, at: w.t };
        }
        b.shot = false;
      }
    }
    if (owner) {
      const dst = 31 + b.r * 0.35;
      b.vx = owner.vx + (owner.x + owner.fx * dst - b.x) * 14;
      b.vy = owner.vy + (owner.y + owner.fy * dst - b.y) * 14;
    }
    const speed = magnitude(b);
    if (speed > 1450) {
      b.vx *= 1450 / speed;
      b.vy *= 1450 / speed;
    }
    const slices = Math.max(1, Math.ceil((speed * dt) / (b.r * 0.45)));
    for (let i = 0; i < slices; i++) {
      const prevX = b.x;
      b.x += (b.vx * dt) / slices;
      b.y += (b.vy * dt) / slices;
      const bound = f.y - b.r;
      const bounce =
        f.setup.mode === "chaos" && f.setup.stadium === "candy-stadium"
          ? 0.98
          : 0.8;
      if (Math.abs(b.y) > bound) {
        b.y = clamp(b.y, -bound, bound);
        b.vy = -Math.sign(b.y) * Math.abs(b.vy) * bounce;
      }
      for (const x of [-f.x, f.x])
        for (const y of [f.goalY - f.goal, f.goalY + f.goal]) {
          const d = Math.hypot(b.x - x, b.y - y),
            radius = b.r + 7;
          if (d >= radius) continue;
          const nx = d ? (b.x - x) / d : -Math.sign(x),
            ny = d ? (b.y - y) / d : 0;
          b.x = x + nx * radius;
          b.y = y + ny * radius;
          const kick = b.vx * nx + b.vy * ny;
          if (kick < 0) {
            b.vx -= 1.8 * kick * nx;
            b.vy -= 1.8 * kick * ny;
          }
        }
      if (Math.abs(b.y - f.goalY) > f.goal - b.r) {
        const edge = f.x - b.r;
        if (Math.abs(b.x) > edge) {
          b.x = clamp(b.x, -edge, edge);
          b.vx = -Math.sign(b.x) * Math.abs(b.vx) * bounce;
        }
      } else if (Math.abs(b.x) >= f.x + b.r && Math.abs(prevX) < f.x + b.r) {
        goal(w, b, b.x > 0 ? 0 : 1);
        return;
      }
    }
    if (!owner) {
      const factor = Math.exp(-stadium(f.setup.stadium).drag * dt);
      b.vx *= factor;
      b.vy *= factor;
    }
  }
  if (f.setup.replay && Math.floor(w.t * 12) !== Math.floor((w.t - dt) * 12)) {
    const list = history.get(w)!;
    list.push({
      players: w.players.map(({ id, x, y }) => ({ id, x, y })),
      balls: f.balls.map(({ x, y, r }) => ({ x, y, r })),
    });
    if (list.length > 44) list.shift();
  }
}
export const animalFootball: Module = {
  id: "animal-football",
  title: "Animal Football",
  icon: "26bd",
  description: "Chuyền, tranh bóng và sút vào khung thành đối phương.",
  action: "SHOOT",
  min: 2,
  max: 12,
  seconds: 240,
  playerCollision: false,
  init(w) {
    setupFootball(w, {
      teams: balancedTeams(w.players.map((p) => p.id)),
      mode: "classic",
      replay: true,
    });
    w.limit = Number.MAX_SAFE_INTEGER;
  },
  move,
  update,
  rank: (p, w) => w.football!.score[w.football!.players[p.id].team],
};
export function footballHud(w: World, id: number): FootballHud {
  const f = w.football!,
    p = f.players[id];
  return {
    team: p.team,
    holding: !!holding(f, id),
    stamina: p.stamina,
    charge: p.charge,
    cool: w.players.find((p) => p.id === id)?.cool ?? 0,
    score: f.score,
    remaining: Math.max(0, Math.ceil((f.overtime ? 240 : 180) - f.elapsed)),
    skill: p.skill,
    acquiredAt: p.acquiredAt,
    label: f.event && w.t - f.event.at < 2.4 ? f.event.label : undefined,
  };
}
export function footballBot(w: World, p: Body): Input {
  const f = w.football!,
    a = f.players[p.id],
    b = holding(f, p.id) ?? f.balls[0];
  if (!b || f.celebration) return neutral();
  const dir = a.team === 0 ? 1 : -1;
  const possess = b.owner === p.id,
    teammate = b.owner >= 0 && f.players[b.owner].team === a.team && !possess;
  const side = w.players.filter(
    (v) => v.online && v.alive && f.players[v.id].team === a.team,
  );
  const chasing = [...side]
    .sort((left, right) => dist(left, b) - dist(right, b) || left.id - right.id)
    .slice(0, Math.ceil(side.length / 2))
    .some((v) => v.id === p.id);
  const lane = side.indexOf(p) % 2 ? 1 : -1;
  const ahead = f.x - dir * p.x;
  const opponents = w.players.filter(
    (v) => f.players[v.id].team !== a.team && dist(v, p) < 118,
  );
  const goalY = f.goalY + Math.sin(p.id * 2.8) * f.goal * 0.41;
  const tx = possess
    ? dir * f.x
    : teammate
      ? clamp(b.x + dir * (120 + (p.id % 3) * 60), -f.x + 50, f.x - 50)
      : chasing
        ? b.x
        : clamp(b.x - dir * f.x * 0.39, -f.x + 55, f.x - 55);
  const ty = possess
    ? goalY
    : teammate
      ? lane * f.y * 0.61
      : chasing
        ? b.y
        : clamp(b.y * 0.34 + lane * f.y * 0.57, -f.y + 48, f.y - 48);
  const dx = tx - p.x,
    dy = ty - p.y,
    size = Math.hypot(dx, dy) || 1;
  return {
    x: dx / Math.max(13, size),
    y: dy / Math.max(13, size),
    sprint: !possess && size > 110,
    footballSkill:
      a.skill === "strike"
        ? possess && ahead < 440
        : a.skill === "raid"
          ? !possess && !teammate && dist(p, b) < 112
          : a.skill === "burst" && size > 145,
    shoot: possess
      ? (ahead < 450 || (ahead < 540 && opponents.length > 0)) &&
        a.charge < (opponents.length > 0 ? 0.37 : 0.7)
      : !teammate && dist(p, b) < 78 && p.cool < 0.001,
    action:
      possess &&
      ahead > 265 &&
      opponents.length > 0 &&
      w.players.some(
        (v) =>
          v.id !== p.id &&
          f.players[v.id].team === a.team &&
          (v.x - p.x) * dir > 65,
      ),
  };
}
