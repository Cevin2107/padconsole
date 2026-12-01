import {
  dist,
  random,
  type Body,
  type Input,
  type Module,
  type World,
} from "../../packages/shared/model";
import {
  bestiary,
  events,
  maps,
  rules,
  upgrades,
  waves,
  weapons,
} from "./config";

type Point = { x: number; y: number };
type Stage =
  | "map"
  | "difficulty"
  | "weapons"
  | "lineup"
  | "countdown"
  | "battle"
  | "upgrade"
  | "boss"
  | "result";
export interface Survivor {
  hp: number;
  max: number;
  weapon: number;
  fire: number;
  skill: number;
  immune: number;
  down: number;
  revive: number;
  rescuer?: number;
  holding: boolean;
  aim: number;
  picks: number[];
  cards: number[];
  selected?: number;
  saves: number;
  damage: number;
  healed: number;
  shield: number;
  power: number;
}
export interface Enemy extends Point {
  id: number;
  kind: number;
  hp: number;
  max: number;
  attack: number;
  hit: number;
  angle: number;
  windup?: number;
  target?: Point;
  pattern?: number;
}
export interface ZombieState {
  stage: Stage;
  until: number;
  map: number;
  difficulty: number;
  wave: number;
  kills: number;
  votes: Record<number, number>;
  party: Record<number, Survivor>;
  enemies: Enemy[];
  bolts: { from: Point; to: Point; color: string; until: number }[];
  hazards: (Point & {
    r: number;
    warn: number;
    until: number;
    damage: number;
  })[];
  loot: (Point & { kind: number })[];
  bounds: Point;
  spawn: number;
  serial: number;
  event?: number;
  eventAt: number;
  raidAt?: number;
  raid?: number;
  frozen: number;
  outcome?: "victory" | "defeat";
  note?: { text: string; until: number };
}
export type ZombieHud = {
  state: Survivor;
  stage: Stage;
  wave: number;
  remaining: number;
  nearby: boolean;
  map: number;
  vote?: number;
};
const edge = (w: World, stage: Stage, duration: number) => {
  w.zombie!.stage = stage;
  w.zombie!.until = w.t + duration;
};
const live = (w: World) => w.players.filter((p) => p.alive);
const count = (p: Survivor, id: number) =>
  p.picks.filter((pick) => pick === id).length;
const note = (w: World, text: string) => {
  w.zombie!.note = { text, until: w.t + 2.5 };
};
export function obstacles(z: ZombieState, time: number) {
  return maps[z.map].blocks.map(([x, y, r], i) => ({
    x: x + (z.map === 5 ? Math.sin(time + i) * 105 : 0),
    y,
    r,
  }));
}
function moveAround(
  p: Point,
  dx: number,
  dy: number,
  radius: number,
  bounds: Point,
  walls: ReturnType<typeof obstacles>,
) {
  const blocked = (x: number, y: number) =>
    walls.some((o) => (o.x - x) ** 2 + (o.y - y) ** 2 < (o.r + radius) ** 2);
  const x = Math.max(-bounds.x + radius, Math.min(bounds.x - radius, p.x + dx));
  const y = Math.max(-bounds.y + radius, Math.min(bounds.y - radius, p.y + dy));
  if (!blocked(x, p.y)) p.x = x;
  if (!blocked(p.x, y)) p.y = y;
}
function clearShot(a: Point, b: Point, walls: ReturnType<typeof obstacles>) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    length = dx * dx + dy * dy || 1;
  return !walls.some((o) => {
    const t = Math.max(
      0,
      Math.min(1, ((o.x - a.x) * dx + (o.y - a.y) * dy) / length),
    );
    return (o.x - a.x - t * dx) ** 2 + (o.y - a.y - t * dy) ** 2 < o.r ** 2;
  });
}
export function zombieChoice(w: World, id: number, choice: number) {
  const z = w.zombie;
  const p = z?.party[id];
  if (!z || !p || !Number.isInteger(choice) || w.t >= z.until) return;
  if (z.stage === "map" && maps[choice]) z.votes[id] = choice;
  if (z.stage === "weapons" && weapons[choice]) p.weapon = choice;
  if (
    z.stage === "upgrade" &&
    p.cards.includes(choice) &&
    p.selected === undefined
  )
    applyUpgrade(p, choice);
}
export function zombieAdvance(w: World, difficulty?: number) {
  const z = w.zombie!;
  if (z.stage === "difficulty" && difficulty !== undefined) {
    if (!Number.isInteger(difficulty) || difficulty < 0 || difficulty > 2)
      return;
    z.difficulty = difficulty;
  }
  if (["map", "difficulty", "weapons"].includes(z.stage)) z.until = w.t;
}
function applyUpgrade(p: Survivor, id: number) {
  p.picks.push(id);
  p.selected = id;
  if (id === 0) {
    p.max += 20;
    p.hp += 20;
  }
}
function spawn(w: World, kind: number, ambush = false) {
  const z = w.zombie!;
  if (z.enemies.length >= rules.maxEnemies) return;
  const alive = live(w);
  const walls = obstacles(z, w.t);
  for (let attempt = 0; attempt < 12; attempt++) {
    const vertical = random(w) < 0.5,
      side = random(w) < 0.5 ? -1 : 1;
    const target =
      ambush && attempt < 8
        ? alive[Math.floor(random(w) * alive.length)]
        : undefined;
    const angle = target ? random(w) * Math.PI * 2 : 0;
    const x = target
      ? target.x + Math.cos(angle) * 310
      : vertical
        ? z.bounds.x * side
        : (random(w) * 2 - 1) * z.bounds.x;
    const y = target
      ? target.y + Math.sin(angle) * 310
      : vertical
        ? (random(w) * 2 - 1) * z.bounds.y
        : z.bounds.y * side;
    if (
      Math.abs(x) > z.bounds.x ||
      Math.abs(y) > z.bounds.y ||
      alive.some((p) => dist(p, { x, y }) < 215) ||
      walls.some((o) => dist(o, { x, y }) < o.r + 35)
    )
      continue;
    const hp = Math.round(
      bestiary[kind][0] *
        [0.75, 1.12, 1.42][z.difficulty] *
        (kind === 8 ? 0.7 + 0.19 * alive.length : 1),
    );
    z.enemies.push({
      id: ++z.serial,
      kind,
      x,
      y,
      hp,
      max: hp,
      attack: w.t + (ambush ? 0.85 : 1.5),
      hit: -1,
      angle: 0,
    });
    return;
  }
}
function heal(p: Survivor, amount: number) {
  const previous = p.hp;
  p.hp = Math.min(p.max, p.hp + amount);
  return p.hp - previous;
}
function hurt(w: World, p: Body, amount: number) {
  const s = w.zombie!.party[p.id];
  if (!p.alive || p.dash > 0 || s.immune > w.t) return;
  if (count(s, 13) && s.shield <= w.t) {
    s.shield = w.t + 18;
    return;
  }
  s.hp = Math.max(
    0,
    s.hp -
      amount * [0.75, 1, 1.25][w.zombie!.difficulty] * (1 - 0.08 * count(s, 4)),
  );
  s.immune = w.t + 0.48;
  p.hit = w.t;
  if (s.hp === 0) {
    p.alive = false;
    p.ko++;
    s.down = w.t + rules.downed;
    s.revive = 0;
    note(w, p.name + " NEEDS HELP!");
  }
}
function hit(w: World, e: Enemy, p: Body, damage: number, explosive = true) {
  if (e.hp <= 0) return;
  const z = w.zombie!,
    s = z.party[p.id];
  s.damage += Math.min(e.hp, damage);
  e.hp -= damage;
  e.hit = w.t;
  if (count(s, 6)) s.healed += heal(s, 1.8 * count(s, 6));
  if (e.hp > 0) return;
  p.score++;
  z.kills++;
  if (z.loot.length < 16 && random(w) < (z.event === 4 ? 0.32 : 0.12))
    z.loot.push({ x: e.x, y: e.y, kind: Math.floor(random(w) * 7) });
  if (explosive && count(s, 12) && random(w) < 0.22)
    for (const other of z.enemies)
      if (dist(e, other) < 100) hit(w, other, p, 30, false);
}
function shoot(w: World, p: Body, skill: boolean) {
  const z = w.zombie!,
    s = z.party[p.id],
    gun = weapons[s.weapon];
  if (skill && s.weapon === 7) {
    for (const ally of live(w))
      if (dist(p, ally) < 340) s.healed += heal(z.party[ally.id], 34);
    note(w, "HEALING PULSE");
    return true;
  }
  const walls = obstacles(z, w.t);
  const targets = z.enemies
    .filter(
      (e) =>
        e.hp > 0 &&
        dist(e, p) < gun.range * (skill ? 1.3 : 1) &&
        clearShot(p, e, walls),
    )
    .sort((a, b) => dist(a, p) - dist(b, p));
  if (!targets.length) return false;
  const spread =
    gun.spread +
    count(s, 7) +
    count(s, 8) +
    (skill && [1, 4, 5, 6].includes(s.weapon) ? 5 : 0);
  for (const e of targets.slice(0, spread)) {
    const power =
      (1 + 0.15 * count(s, 1)) *
      (s.power > w.t ? 2 : 1) *
      (skill ? [4, 3, 2.4, 3.4, 2.5, 2.6, 2.7, 1][s.weapon] : 1);
    hit(w, e, p, gun.damage * power * (random(w) < 0.12 * count(s, 9) ? 2 : 1));
    s.aim = Math.atan2(e.y - p.y, e.x - p.x);
    if (z.bolts.length < 100)
      z.bolts.push({
        from: { x: p.x, y: p.y },
        to: { x: e.x, y: e.y },
        color: gun.color,
        until: w.t + (skill ? 0.22 : 0.11),
      });
    if (s.weapon === 4)
      moveAround(
        e,
        Math.cos(s.aim) * 25,
        Math.sin(s.aim) * 25,
        20,
        z.bounds,
        walls,
      );
  }
  if (s.weapon === 7)
    for (const ally of live(w))
      if (ally !== p && dist(p, ally) < 145)
        s.healed += heal(z.party[ally.id], 2);
  return true;
}
function area(
  w: World,
  target: Point,
  r: number,
  duration: number,
  damage: number,
) {
  w.zombie!.hazards.push({
    x: target.x,
    y: target.y,
    r,
    warn: w.t + 0.7,
    until: w.t + 0.7 + duration,
    damage,
  });
}
function advance(w: World) {
  const z = w.zombie!;
  switch (z.stage) {
    case "map": {
      const totals = maps.map(
        (_, i) => Object.values(z.votes).filter((v) => v === i).length,
      );
      const tied = totals
        .map((n, i) => (n === Math.max(...totals) ? i : -1))
        .filter((i) => i >= 0);
      z.map = Object.keys(z.votes).length
        ? tied[Math.floor(random(w) * tied.length)]
        : 2;
      edge(w, "difficulty", 8);
      break;
    }
    case "difficulty":
      edge(w, "weapons", 15);
      break;
    case "weapons":
      edge(w, "lineup", 2.5);
      break;
    case "lineup":
      edge(w, "countdown", 3);
      break;
    case "boss":
    case "countdown":
      edge(w, "battle", waves[z.wave - 1]);
      z.spawn = w.t + (z.difficulty ? 0.38 : 0.65);
      z.raid = 0;
      z.raidAt = w.t + [12, 5, 3.8][z.difficulty];
      if (z.wave < 10 && z.difficulty) {
        const opening = [1, 0, 3, 1, 0, 6];
        for (let i = 0; i < Math.min(12, 3 + w.players.length); i++)
          spawn(w, opening[i % opening.length], true);
      }
      z.eventAt = w.t + 12;
      if (z.wave !== 10) note(w, "SURVIVE!");
      if (z.wave === 5) spawn(w, 7);
      if (z.wave === 10) {
        spawn(w, 8);
        if (!z.enemies.some((e) => e.kind === 8)) {
          const hp = Math.round(
            bestiary[8][0] *
              [0.75, 1, 1.32][z.difficulty] *
              (0.7 + 0.19 * live(w).length),
          );
          z.enemies.push({
            id: ++z.serial,
            kind: 8,
            x: 0,
            y: -z.bounds.y,
            hp,
            max: hp,
            attack: w.t + 2,
            hit: -1,
            angle: 0,
          });
        }
      }
      break;
    case "battle":
      if (z.wave === 10) {
        finish(w, "defeat");
        return;
      }
      z.enemies = [];
      z.hazards = [];
      z.bolts = [];
      z.loot = [];
      z.event = undefined;
      for (const p of w.players) {
        const s = z.party[p.id];
        if (!p.alive) s.hp = s.max * 0.3;
        else heal(s, s.max * 0.2);
        p.alive = true;
        s.down = 0;
        s.revive = 0;
        const options = upgrades
          .map((_, i) => i)
          .filter(
            (i) =>
              count(s, i) < (i === 13 ? 1 : 3) &&
              !(i === 8 && [4, 5, 7].includes(s.weapon)),
          );
        s.cards = [];
        while (s.cards.length < 3 && options.length)
          s.cards.push(
            options.splice(Math.floor(random(w) * options.length), 1)[0],
          );
        s.selected = undefined;
      }
      edge(w, "upgrade", 15);
      break;
    case "upgrade":
      for (const s of Object.values(z.party))
        if (s.selected === undefined && s.cards.length)
          applyUpgrade(s, s.cards[Math.floor(random(w) * s.cards.length)]);
      z.wave++;
      edge(w, z.wave === 10 ? "boss" : "countdown", 3);
      break;
  }
}
function finish(w: World, outcome: "victory" | "defeat") {
  w.zombie!.outcome = outcome;
  edge(w, "result", 3);
}
export const zombie: Module = {
  id: "zombie",
  title: "Zombie Invasion",
  action: "DASH",
  icon: "1f344",
  description:
    "Giữ đội hình, cứu đồng đội và đánh bại King Zombo qua 10 đợt zombie.",
  min: 2,
  max: 12,
  seconds: 900,
  playerCollision: false,
  init(w) {
    const size =
      w.players.length <= 3
        ? 0
        : w.players.length <= 5
          ? 1
          : w.players.length <= 8
            ? 2
            : 3;
    const party: ZombieState["party"] = {};
    for (const [index, p] of w.players.entries()) {
      const angle = (index * 2 * Math.PI) / w.players.length;
      p.x = Math.cos(angle) * 155;
      p.y = Math.sin(angle) * 125;
      party[p.id] = {
        hp: rules.hp,
        max: rules.hp,
        weapon: 0,
        fire: 0,
        skill: 0,
        immune: 0,
        down: 0,
        revive: 0,
        holding: false,
        aim: angle,
        picks: [],
        cards: [],
        saves: 0,
        damage: 0,
        healed: 0,
        shield: 0,
        power: 0,
      };
    }
    w.zombie = {
      stage: "map",
      until: 20,
      map: 2,
      difficulty: 1,
      wave: 1,
      kills: 0,
      votes: {},
      party,
      enemies: [],
      bolts: [],
      hazards: [],
      loot: [],
      bounds: { x: 660 + size * 55, y: 345 + size * 30 },
      spawn: 0,
      serial: 0,
      eventAt: 0,
      frozen: 0,
    };
  },
  move(p, input, w, dt) {
    const z = w.zombie!,
      s = z.party[p.id];
    if (z.stage !== "battle") return;
    s.holding = !!input.brake;
    p.cool = Math.max(0, p.cool - dt);
    p.dash = Math.max(0, p.dash - dt);
    const length = Math.hypot(input.x, input.y);
    if (length > 0.07 && !p.dash) {
      p.fx = input.x / length;
      p.fy = input.y / length;
    }
    if (input.action && !p.cool) {
      p.cool = rules.dashCooldown * (1 - 0.17 * count(s, 10));
      p.dash = rules.dashDuration;
    }
    const speed = rules.speed * (1 + 0.1 * count(s, 2));
    const targetX = p.dash
      ? p.fx * speed * 3.4
      : (input.x * speed) / Math.max(1, length);
    const targetY = p.dash
      ? p.fy * speed * 3.4
      : (input.y * speed) / Math.max(1, length);
    const blend = z.map === 3 && !p.dash ? Math.min(1, dt * 3) : 1;
    p.vx += (targetX - p.vx) * blend;
    p.vy += (targetY - p.vy) * blend;
    moveAround(
      p,
      p.vx * dt,
      p.vy * dt,
      rules.radius,
      z.bounds,
      obstacles(z, w.t),
    );
    if (input.gas && s.skill <= w.t && shoot(w, p, true)) {
      s.skill = w.t + rules.skillCooldown;
      s.fire = w.t + 0.14;
    }
    if (s.fire <= w.t && shoot(w, p, false))
      s.fire = w.t + weapons[s.weapon].rate / (1 + 0.15 * count(s, 3));
    if (count(s, 5)) heal(s, dt * count(s, 5) * 1.5);
  },
  update(w, dt) {
    const z = w.zombie!;
    if (z.stage === "result") {
      if (w.t >= z.until) w.done = true;
      return;
    }
    if (
      z.wave === 10 &&
      z.stage === "battle" &&
      z.enemies.some((e) => e.kind === 8 && e.hp <= 0)
    ) {
      finish(w, "victory");
      return;
    }
    if (w.t >= z.until) {
      advance(w);
      return;
    }
    if (z.stage !== "battle") return;
    const alive = live(w);
    if (!alive.length) {
      finish(w, "defeat");
      return;
    }

    z.bolts = z.bolts.filter((b) => b.until > w.t);
    z.hazards = z.hazards.filter((h) => h.until > w.t);
    if (z.wave >= 3 && w.t >= z.eventAt) {
      z.eventAt = z.until + 1;
      z.event = Math.floor(random(w) * events.length);
      note(w, events[z.event]);
      if (z.event === 3) z.loot.push({ x: 0, y: 0, kind: 6 });
    }
    if (
      (z.map === 4 || z.event === 2) &&
      Math.floor(w.t / 4) !== Math.floor((w.t - dt) / 4)
    )
      area(w, alive[Math.floor(random(w) * alive.length)], 78, 2.6, 12);
    for (const h of z.hazards)
      if (w.t >= h.warn)
        for (const p of alive) if (dist(h, p) < h.r) hurt(w, p, h.damage);
    if (w.t >= (z.raidAt ?? Infinity) && z.until - w.t > 2) {
      const raid = ((z.raid ?? 0) + z.wave - 1) % 4;
      const formations = [
        [1, 1, 6],
        [3, 3, 0],
        [4, 4, 1],
        [2, 5, 6],
      ];
      note(
        w,
        [
          "PHỤC KÍCH · BẦY LAO TỚI",
          "MƯA ĐỘC · TẢN RA!",
          "BẦY CẢM TỬ · GIỮ KHOẢNG CÁCH",
          "QUÂN TIẾP VIỆN · HẠ SCREAMER!",
        ][raid],
      );
      for (
        let i = 0;
        i < Math.min(11, 2 + Math.ceil(w.players.length / 2) + z.difficulty);
        i++
      )
        spawn(w, formations[raid][i % 3], true);
      if (raid === 1)
        for (const p of alive.slice(0, 5)) area(w, p, 65, 1.6, 12 + z.wave);
      z.raid = (z.raid ?? 0) + 1;
      z.raidAt = w.t + Math.max(6, [15, 11, 8.5][z.difficulty] - z.wave * 0.3);
    }
    if (w.t >= z.spawn) {
      const available = [0, 1, 3, 4, 6, 2, 5, 7].slice(
        0,
        Math.min(8, z.wave + (z.difficulty ? 2 : 0)),
      );
      const kind =
        random(w) < (z.difficulty ? 0.26 : 0.5)
          ? 0
          : available[Math.floor(random(w) * available.length)];
      for (
        let i = 0;
        i <
        Math.ceil(w.players.length / (z.difficulty ? 3 : 4)) +
          (z.difficulty === 2 ? 1 : 0);
        i++
      )
        spawn(w, z.wave >= 6 && random(w) < 0.2 ? 2 : kind);
      z.spawn =
        w.t + Math.max(0.38, [1.65, 0.99, 0.76][z.difficulty] - z.wave * 0.055);
    }

    const walls = obstacles(z, w.t);
    const grid = new Map<string, Enemy[]>();
    const cell = (x: number, y: number) =>
      Math.floor(x / 64) + ":" + Math.floor(y / 64);
    for (const e of z.enemies) {
      const key = cell(e.x, e.y);
      const group = grid.get(key);
      if (group) group.push(e);
      else grid.set(key, [e]);
    }
    for (const e of z.enemies) {
      if (e.hp <= 0) continue;
      const target = alive.reduce((a, b) => (dist(e, a) < dist(e, b) ? a : b));
      const distance = dist(e, target);
      const aim = Math.atan2(target.y - e.y, target.x - e.x);
      const [_, speed, damage] = bestiary[e.kind];
      const boss = e.kind === 8,
        phase = e.hp / e.max < 0.3 ? 2 : e.hp / e.max < 0.6 ? 1 : 0;
      e.angle = aim;
      if (e.windup !== undefined && w.t >= e.windup) {
        if (e.pattern === 1 && e.target) {
          const a = Math.atan2(e.target.y - e.y, e.target.x - e.x);
          for (let i = 0; i < 9; i++) {
            moveAround(
              e,
              Math.cos(a) * 19,
              Math.sin(a) * 19,
              22,
              z.bounds,
              walls,
            );
            for (const p of alive)
              if (dist(e, p) < (boss ? 59 : 41)) hurt(w, p, damage);
          }
        }
        if (e.pattern === 3) {
          spawn(w, 0);
          spawn(w, 1);
          spawn(w, 0);
        }
        if (e.kind === 4) e.hp = 0;
        delete e.windup;
        delete e.target;
      }
      const specialRange = boss
        ? 650
        : e.kind === 5
          ? 300
          : e.kind === 6 || e.kind === 1
            ? 290
            : e.kind === 3
              ? 260
              : e.kind === 4
                ? 84
                : e.kind === 1
                  ? 155
                  : e.kind === 2
                    ? 90
                    : e.kind === 7
                      ? 330
                      : 0;
      if (
        distance < specialRange &&
        w.t >= e.attack &&
        e.windup === undefined
      ) {
        e.attack = w.t + (boss ? 3.8 - phase * 0.7 : e.kind === 5 ? 7 : 4);
        e.windup = w.t + 0.7;
        e.target = { x: target.x, y: target.y };
        e.pattern = boss
          ? Math.floor(random(w) * (phase === 0 ? 2 : phase === 1 ? 4 : 5))
          : e.kind === 6
            ? 1
            : e.kind === 5
              ? 3
              : e.kind === 2
                ? 0
                : e.kind === 7
                  ? z.serial % 3 === 0
                    ? 3
                    : 4
                  : 2;
        if (e.pattern !== 3)
          area(
            w,
            e.pattern === 0 || e.kind === 4 ? e : e.target,
            e.pattern === 4
              ? boss
                ? 170
                : 105
              : boss
                ? 112
                : e.kind === 4
                  ? 105
                  : e.kind === 2
                    ? 95
                    : 62,
            e.kind === 3 ? 2.5 : 0.18,
            damage,
          );
      }
      if (e.windup === undefined) {
        let dx = Math.cos(aim),
          dy = Math.sin(aim);
        for (let ix = -1; ix <= 1; ix++)
          for (let iy = -1; iy <= 1; iy++) {
            for (const other of grid.get(cell(e.x + ix * 64, e.y + iy * 64)) ??
              []) {
              if (other === e) continue;
              const separation = dist(e, other);
              if (separation > 0 && separation < 44) {
                dx += (((e.x - other.x) / 44) * (44 - separation)) / separation;
                dy += (((e.y - other.y) / 44) * (44 - separation)) / separation;
              }
            }
          }
        const factor =
          (z.frozen > w.t ? 0.43 : 1) *
          (z.event === 0 ? 1.23 : 1) *
          (boss ? 1 + phase * 0.19 : 1);
        const step = speed * [1, 1.16, 1.29][z.difficulty] * factor * dt,
          ox = e.x,
          oy = e.y;
        moveAround(e, dx * step, dy * step, boss ? 32 : 15, z.bounds, walls);
        if (Math.hypot(e.x - ox, e.y - oy) < step * 0.35) {
          const detour = aim + (e.id % 2 ? 1 : -1) * 1.3;
          moveAround(
            e,
            Math.cos(detour) * step,
            Math.sin(detour) * step,
            boss ? 32 : 15,
            z.bounds,
            walls,
          );
        }
      }
      if (distance < (boss ? 63 : 34) && w.t >= e.attack) {
        hurt(w, target, damage);
        e.attack = w.t + 0.78;
      }
    }
    if (!z.enemies.some((e) => e.kind === 8 && e.hp <= 0))
      z.enemies = z.enemies.filter((e) => e.hp > 0);
    for (const p of alive) {
      const s = z.party[p.id];
      z.loot = z.loot.filter((item) => {
        if (dist(p, item) > 42) return true;
        if (item.kind === 0 || item.kind === 6) s.healed += heal(s, 32);
        if (item.kind === 1 || item.kind === 6)
          for (const ally of alive) s.healed += heal(z.party[ally.id], 18);
        if (item.kind === 2) s.immune = w.t + 5;
        if (item.kind === 3) s.power = w.t + 8;
        if (item.kind === 4) z.frozen = w.t + 5;
        if (item.kind === 5)
          for (const enemy of z.enemies)
            if (dist(p, enemy) < 450) hit(w, enemy, p, 90);
        return false;
      });
    }
    for (const p of w.players) {
      const s = z.party[p.id];
      if (p.alive || s.down <= w.t) continue;
      const helper = alive.find(
        (a) =>
          a.alive &&
          a.online &&
          z.party[a.id].holding &&
          dist(a, p) < 75 &&
          w.t - a.hit > 0.45,
      );
      if (!helper || helper.id !== s.rescuer) s.revive = 0;
      s.rescuer = helper?.id;
      if (!helper) continue;
      s.revive += dt * (1 + 0.25 * count(z.party[helper.id], 11));
      if (s.revive >= rules.revive) {
        s.hp = s.max * 0.35;
        s.immune = w.t + 2;
        s.down = 0;
        s.revive = 0;
        s.rescuer = undefined;
        p.alive = true;
        p.outAt = -1;
        z.party[helper.id].saves++;
        note(w, "HEROIC SAVE!");
      }
    }
    if (!live(w).length) finish(w, "defeat");
  },
  rank(p, w) {
    return (w.zombie?.outcome === "victory" ? 1000 : 0) + p.score;
  },
};

export function zombieBot(w: World, p: Body): Input {
  const z = w.zombie!;
  const s = z.party[p.id];
  if (z.stage === "weapons") zombieChoice(w, p.id, [0, 2, 4, 7][p.id % 4]);
  if (z.stage === "upgrade" && s.cards.length)
    zombieChoice(w, p.id, s.cards[0]);
  if (z.stage !== "battle") return { x: 0, y: 0, action: false };

  const closest = <T extends Point>(options: T[]) =>
    options.reduce<T | undefined>(
      (best, item) => (!best || dist(p, item) < dist(p, best) ? item : best),
      undefined,
    );
  const downed = closest(
    w.players.filter(
      (ally) => ally.online && !ally.alive && z.party[ally.id].down > w.t,
    ),
  );
  const enemy = closest(z.enemies.filter((target) => target.hp > 0));
  const threat = enemy ? dist(p, enemy) : Infinity;
  const gas =
    s.weapon === 7 ? s.hp < s.max * 0.72 : threat < weapons[s.weapon].range;
  if (downed && dist(p, downed) < 70 && threat > 80)
    return { x: 0, y: 0, action: false, brake: true, gas };

  const hazard = z.hazards.find(
    (area) => area.until > w.t && dist(p, area) < area.r + 38,
  );
  const danger = hazard ?? (threat < 145 ? enemy : undefined);
  const goal = downed ??
    closest(z.loot.filter((item) => dist(p, item) < 360)) ??
    enemy ?? {
      x: Math.cos(w.t * 0.4 + p.id) * 155,
      y: Math.sin(w.t * 0.4 + p.id) * 155,
    };
  const heading = danger
    ? Math.atan2(p.y - danger.y, p.x - danger.x)
    : Math.atan2(goal.y - p.y, goal.x - p.x);
  const walls = obstacles(z, w.t);
  const sign = p.id % 2 ? -1 : 1;
  for (const offset of [
    0,
    0.7 * sign,
    -0.7 * sign,
    1.5 * sign,
    -1.5 * sign,
    Math.PI,
  ]) {
    const x = Math.cos(heading + offset),
      y = Math.sin(heading + offset);
    const probe = { x: p.x, y: p.y };
    moveAround(probe, x * 55, y * 55, rules.radius, z.bounds, walls);
    if (dist(p, probe) > 38)
      return { x, y, action: !!danger && Math.abs(offset) < 0.1, gas };
  }
  return { x: 0, y: 0, action: false, gas };
}
