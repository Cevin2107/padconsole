import { random, type Body, type Input, type Module, type World } from "../../packages/shared/model";
import { giftMaps, type GiftMap } from "./maps";
import { terrainHeight } from "./terrain";

export type Kind = "small" | "premium" | "gold" | "giant" | "mystery";
export type Power = "boots" | "magnet" | "shield" | "super" | "decoy" | "lock";
type Point = { x: number; y: number };
type Gift = Point & { id: number; kind: Kind; value: number; decoy?: number; available?: number };
type Runner = { base: Point; hand: Gift[]; stock: Gift[]; punch: number; stun: number; guard: number; boost: number; magnet: number; lock: number; alert: number; super: boolean; item?: Power; stolen: number; collected: number; drops: number; lowRank: number };
type PowerDrop = Point & { kind: Power; id: number };
export type GiftState = { map: GiftMap; width: number; height: number; nextGift: number; serial: number; ground: Gift[]; powers: PowerDrop[]; supply: { wave: number; arrives: number; expires: number; beacons: PowerDrop[] }; runners: Record<number, Runner>; event?: Point & { at: number; id: number; kind: "pick" | "deposit" | "steal" | "punch" | "gold" } };
export type GiftResult = ReturnType<typeof giftResults>;
const powers: Power[] = ["boots", "magnet", "shield", "super", "decoy", "lock"];
export const supplyTimes = [12, 29, 46, 63, 80, 94, 106, 115] as const;
export const powerLooks: Record<Power, { color: number; mark: string; name: string }> = {
  boots: { color: 0xffbb46, mark: "»", name: "Giày tốc độ" },
  magnet: { color: 0x67bafc, mark: "∩", name: "Nam châm" },
  shield: { color: 0x6eebb6, mark: "⬡", name: "Khiên" },
  super: { color: 0xff765f, mark: "✦", name: "Siêu đấm" },
  decoy: { color: 0xe595ff, mark: "?", name: "Quà giả" },
  lock: { color: 0xffd9a0, mark: "▣", name: "Khóa kho" },
};
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
export const baseRadius = 79;
const stats = (w: World, p: Body) => w.gift!.runners[p.id];
const rank = (p: Body, w: World) => p.score * 1000 + stats(w, p).stock.length;
const score = (p: Body, runner: Runner) => p.score = runner.stock.reduce((sum, gift) => sum + gift.value, 0);
const fits = (runner: Runner, gift: Gift) => runner.hand.length < 3 && !runner.hand.some(g => g.kind === "giant") && (gift.kind !== "giant" || !runner.hand.length);
function spawn(w: World, initial = false) {
  const s = w.gift!;
  const roll = random(w);
  const kind: Kind = initial || w.t < 30 ? (roll < .85 ? "small" : "premium") :
    roll < .4 ? "small" : roll < .64 ? "premium" : roll < .78 ? "mystery" : roll < .94 || w.t < 90 ? "gold" : "giant";
  const angle = random(w) * Math.PI * 2;
  const radius = Math.sqrt(random(w)) * (s.serial % 5 === 0 ? .69 : .44);
  const x = Math.cos(angle) * s.width * radius;
  const gift = { id: ++s.serial, x: s.map === "christmas" && Math.abs(x) < 83 ? Math.sign(x || 1) * 83 : x, y: Math.sin(angle) * s.height * radius, kind,
    value: kind === "small" ? 1 : kind === "premium" ? 3 : kind === "gold" ? 5 : kind === "giant" ? 8 : 0 };
  s.ground.push(gift);
  if (kind === "gold" || kind === "giant") s.event = { x: gift.x, y: gift.y, id: ++s.serial, at: w.t, kind: "gold" };
}
// Offsets measured from the middle of each bank. Opposing seats share the same
// layout, and busy banks open a second lane instead of closing up the gaps.
const tentLayouts: readonly (readonly (readonly [number, number])[])[] = [
  [[.73, 0]],
  [[.73, -.56], [.73, .56]],
  [[.82, -.69], [.82, .69], [.54, 0]],
  [[.83, -.68], [.83, .68], [.49, -.40], [.49, .40]],
  [[.83, -.73], [.83, .73], [.49, -.52], [.49, .52], [.83, 0]],
  [[.83, -.75], [.83, .75], [.49, -.69], [.49, .69], [.83, 0], [.49, 0]],
];

export function setupGift(w: World, map?: string) {
  const size = w.players.length <= 3 ? .76 : w.players.length <= 5 ? .86 : w.players.length <= 8 ? .94 : 1;
  const s: GiftState = { map: giftMaps.find(m => m.id === map)?.id ?? giftMaps[0].id, width: 855 * size, height: 400 * size, nextGift: 1, serial: 0, ground: [], powers: [], supply: { wave: 0, arrives: supplyTimes[0], expires: 0, beacons: [] }, runners: {} };
  w.gift = s;
  const slots = tentLayouts[Math.ceil(w.players.length / 2) - 1];
  w.players.forEach((p, i) => {
    const [depth, row] = slots[i >> 1];
    const base = { x: (i % 2 ? 1 : -1) * depth * s.width, y: row * s.height };
    Object.assign(p, base);
    s.runners[p.id] = { base, hand: [], stock: [], punch: 0, stun: 0, guard: 0, boost: 0, magnet: 0, lock: 0, alert: 0, super: false, stolen: 0, collected: 0, drops: 0, lowRank: 1 };
  });
  for (let i = 0; i < w.players.length + 3; i++) spawn(w, true);
}
function updateSupply(w: World, s: GiftState) {
  const supply = s.supply;
  if (s.powers.length && w.t >= supply.expires) s.powers = [];
  if (w.t >= supply.arrives - 3 && supply.beacons.length === 0) {
    const rows = w.players.length >= 9 ? 3 : w.players.length >= 5 ? 2 : 1;
    const startsOnLeft = random(w) < .5;
    for (let slot = 0; slot < rows * 2; slot++) {
      const side = (slot % 2 === 0) === startsOnLeft ? -1 : 1;
      const candidates = Array.from({ length: 18 }, () => ({
        x: side * (86 + random(w) * (s.width * .65 - 86)),
        y: (random(w) * 2 - 1) * (s.height - 62),
      }));
      const clearance = (point: Point) => Math.min(
        ...supply.beacons.map(p => distance(p, point)),
        ...Object.values(s.runners).map(({ base }) => distance(base, point) - 44),
      );
      const point = candidates.find(p => clearance(p) >= 117) ??
        candidates.reduce((best, p) => clearance(p) > clearance(best) ? p : best);
      supply.beacons.push({ ...point, kind: powers[Math.floor(random(w) * powers.length)], id: ++s.serial });
    }
  }
  if (w.t < supply.arrives) return;
  s.powers = supply.beacons;
  supply.beacons = [];
  supply.wave++;
  supply.expires = Math.min(w.limit, w.t + 8);
  supply.arrives = supplyTimes[supply.wave] ?? w.limit + 4;
}
function event(w: World, p: Point, kind: NonNullable<GiftState["event"]>["kind"]) {
  w.gift!.event = { x: p.x, y: p.y, at: w.t, id: ++w.gift!.serial, kind };
}
function drop(w: World, p: Body, gift: Gift) {
  w.gift!.ground.push({ ...gift, x: p.x, y: p.y, available: w.t + .27 });
}
function collect(w: World, p: Body, reach: number, steal: boolean) {
  const s = w.gift!, r = stats(w, p);
  let closest = reach, pick = -1;
  for (const [i, g] of s.ground.entries()) {
    const d = distance(p, g);
    if (d < closest && (g.available ?? 0) <= w.t && g.decoy !== p.id && fits(r, g)) {
      closest = d; pick = i;
    }
  }
  if (pick >= 0) {
    const [g] = s.ground.splice(pick, 1);
    if (g.decoy !== undefined) {
      if (r.guard <= w.t) { r.stun = w.t + .4; r.guard = w.t + 1; }
    } else {
      r.hand.push(g); r.collected++; event(w, p, "pick");
    }
    return true;
  }
  if (!steal) return false;
  const target = w.players.find(q => {
    const victim = stats(w, q);
    return p.id !== q.id && victim.lock <= w.t && distance(p, victim.base) < baseRadius && victim.stock.some(g => fits(r, g));
  });
  if (!target) return false;
  const victim = stats(w, target);
  const i = victim.stock.reduce((last, gift, index) => fits(r, gift) ? index : last, -1);
  r.hand.push(...victim.stock.splice(i, 1));
  r.stolen++; victim.alert = w.t + 2;
  score(target, victim);
  event(w, victim.base, "steal");
  return true;
}
function activate(w: World, p: Body, r: Runner) {
  switch (r.item) {
    case "boots": r.boost = w.t + 5; break;
    case "magnet": r.magnet = w.t + 5; break;
    case "shield": p.shield = true; break;
    case "super": r.super = true; break;
    case "lock": r.lock = w.t + 5; break;
    case "decoy": drop(w, p, { id: ++w.gift!.serial, kind: "small", value: 0, decoy: p.id, x: p.x, y: p.y }); break;
  }
  r.item = undefined;
}
export const giftThief: Module = {
  id: "gift-thief", title: "Gift Thief", icon: "1f381", action: "NHẶT", description: "Nhặt quà, cướp kho đối thủ và mang chiến lợi phẩm về căn cứ.", min: 2, max: 12, seconds: 120,
  playerCollision: false, init: setupGift, rank,
  move(p, input, w, dt) {
    const s = w.gift!, r = stats(w, p);
    p.cool = Math.max(0, p.cool - dt);
    p.vx = p.vy = 0;
    if (!p.online || r.stun > w.t || w.t >= w.limit) { p.dash = 0; return; }
    const length = Math.hypot(input.x, input.y);
    if (length > .05 && !p.dash) { p.fx = input.x / length; p.fy = input.y / length; }
    if (input.kitchenDash && !p.cool) { p.cool = 3; p.dash = .24; }
    const load = r.hand.reduce((n, g) => n + (g.kind === "giant" ? 4 : g.kind === "premium" ? 1.4 : 1), 0);
    const onBridge = s.map === "christmas" && Math.abs(p.x) < 112 && Math.abs(Math.abs(p.y) - s.height * .48) < 48;
    const climb = onBridge || length < .05 ? 0 : terrainHeight(s, p.x + p.fx * 24, p.y + p.fy * 24) - terrainHeight(s, p.x, p.y);
    const grade = 1 - Math.min(.16, Math.max(-.08, climb / 80));
    const speed = 308 * (1 - load * .085) * (r.boost > w.t ? 1.3 : 1) * grade;
    p.vx = speed * (p.dash ? p.fx * 2.2 : input.x / Math.max(1, length));
    p.vy = speed * (p.dash ? p.fy * 2.2 : input.y / Math.max(1, length));
    p.dash = Math.max(0, p.dash - dt);
    const belt = s.map === "factory" && Math.abs(p.x) < s.width * .51 && Math.abs(Math.abs(p.y) - s.height * .32) < 22
      ? Math.sign(p.y) * 75 : 0;
    const x = p.x + (p.vx + belt) * dt, y = p.y + p.vy * dt;
    const useBridge = s.map === "christmas";
    const bridge = Math.abs(Math.abs(y) - s.height * .48) < 48;
    p.x = Math.max(-s.width + 24, Math.min(s.width - 24, useBridge && !bridge && Math.abs(x) < 54 ? Math.sign(p.x || x || 1) * 54 : x));
    p.y = Math.max(-s.height + 24, Math.min(s.height - 24, useBridge && Math.abs(p.x) < 54 && !bridge ? p.y : y));
    if (input.action && !collect(w, p, 64, true) && r.hand.length && distance(p, r.base) > baseRadius) drop(w, p, r.hand.pop()!);
    if (input.kitchenThrow && r.punch <= w.t) {
      r.punch = w.t + 2;
      event(w, p, "punch");
      const target = w.players.filter(q => q.id !== p.id && q.online && stats(w, q).guard <= w.t && distance(p, q) < 83)
        .sort((a, b) => distance(p, a) - distance(p, b))[0];
      if (target?.shield) target.shield = false;
      else if (target) {
        const victim = stats(w, target);
        victim.stun = w.t + .6; victim.guard = w.t + 1.5;
        const dropped = victim.hand.splice(r.super ? 0 : -1);
        r.drops += dropped.length;
        dropped.forEach(g => drop(w, target, g));
      }
      r.super = false;
    }
    if (input.giftItem) activate(w, p, r);
    if (r.magnet > w.t) collect(w, p, 112, false);
    if (r.hand.length && distance(p, r.base) < baseRadius - 8) {
      for (const gift of r.hand) if (gift.kind === "mystery" && !gift.value) gift.value = 1 + Math.floor(random(w) * 6);
      r.stock.push(...r.hand.splice(0)); score(p, r); event(w, r.base, "deposit");
    }
    if (!r.item) {
      const i = s.powers.findIndex(item => distance(p, item) < 42);
      if (i >= 0) r.item = s.powers.splice(i, 1)[0].kind;
    }
  },
  update(w) {
    const s = w.gift!;
    if (w.t >= w.limit) { w.done = true; return; }
    if (w.t >= s.nextGift) {
      s.nextGift = w.t + (w.t >= 90 ? .65 : 1.65);
      if (s.ground.length < w.players.length * 3 + 9) spawn(w);
    }
    updateSupply(w, s);
    if (Math.floor(w.t * 60) % 30 === 0)
      for (const p of w.players) stats(w, p).lowRank = Math.max(stats(w, p).lowRank, giftHud(w, p.id).place);
  },
};
export function giftHud(w: World, id: number) {
  const p = w.players.find(q => q.id === id)!, r = stats(w, p);
  return { score: p.score, place: 1 + w.players.filter(q => rank(q, w) > rank(p, w)).length, carrying: r.hand.length,
    value: r.hand.reduce((n, g) => n + (g.kind === "mystery" ? 0 : g.value), 0), mystery: r.hand.some(g => g.kind === "mystery"),
    item: r.item, punch: Math.max(0, r.punch - w.t), dash: p.cool, alert: Math.max(0, r.alert - w.t), time: Math.ceil(w.limit - w.t),
    supply: w.gift!.supply.beacons.length ? Math.max(1, Math.ceil(w.gift!.supply.arrives - w.t)) : 0 };
}
export type GiftHud = ReturnType<typeof giftHud>;
export function giftResults(w: World) {
  const order = [...w.players].sort((a, b) => rank(b, w) - rank(a, w));
  return order.map(p => {
    const { stolen, collected, drops, stock, lowRank } = stats(w, p);
    const { place, score } = giftHud(w, p.id);
    return { id: p.id, place, score, boxes: stock.length, stolen, collected, drops, comeback: lowRank - place };
  });
}
export function giftBot(w: World, p: Body, bias: number): Input {
  const s = w.gift!, r = stats(w, p);
  const targets = s.ground.filter(g => g.decoy === undefined && (g.available ?? 0) <= w.t && fits(r, g));
  const nearbyBases = w.players.filter(q => q.id !== p.id && q.score && stats(w, q).lock < w.t)
    .map(q => stats(w, q)).filter(q => q.stock.some(g => fits(r, g)));
  const goal = r.hand.length >= 2 || r.hand.some(g => g.kind === "giant") || (r.hand.length && (w.limit - w.t < 6 || !targets.length))
    ? r.base : [...targets, ...nearbyBases.map(q => q.base), ...(!r.item && bias % 3 !== 0 ? s.powers : [])].sort((a, b) => distance(a, p) - distance(b, p))[0] ?? r.base;
  const target = s.map === "christmas" && goal.x * p.x < 0
    ? { x: Math.abs(p.y - (p.y < 0 ? -1 : 1) * s.height * .48) < 25 ? Math.sign(goal.x) * 110 : Math.sign(p.x) * 93, y: (p.y < 0 ? -1 : 1) * s.height * .48 }
    : goal;
  const d = Math.max(1, distance(p, target));
  const rival = w.players.some(q => q.id !== p.id && stats(w, q).hand.length && distance(p, q) < 75);
  return { x: (target.x - p.x) / d, y: (target.y - p.y) / d,
    action: goal !== r.base && !s.powers.some(power => power === goal) && distance(p, goal) < 53 && (Math.floor(w.t * (5 + bias)) % 2 === 0),
    kitchenThrow: rival, kitchenDash: d > 225 && !p.cool, giftItem: !!r.item && (r.item !== "super" || rival) };
}

