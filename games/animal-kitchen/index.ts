import { random, type Body, type Input, type Module, type World } from "../../packages/shared/model";
import {
  burningTime,
  cookingTime,
  counterHalf as half,
  fireTime,
  ingredients,
  kitchenById,
  kitchenProjection,
  layout,
  recipes,
  stationNames,
  tile,
  washTime,
  type Ingredient,
  type KitchenMode,
  type Recipe,
  type StationKind,
  type Step,
} from "./config";

export type Food = { id: number; kind: Ingredient; stage: "raw" | "cut" | "cooked" | "burnt" };
export type Dish = { id: number; kind: "plate"; dirty: boolean; steps: Step[] };
export type Item = Food | Dish | { id: number; kind: "tool" };
export type Station = { kind: StationKind; x: number; y: number; item?: Item; progress?: number; fire?: number; extinguish?: number };
export type Order = { id: number; recipe: Recipe; due: number; life: number };
export type Flight = { item: Food; x: number; y: number; vx: number; vy: number; started: number };
type Loose = { item: Item; x: number; y: number };
export type KitchenStats = { score: number; served: number; missed: number; tips: number; combo: number; best: number; stars: number };
export type Kitchen = {
  width: number; height: number; stations: Station[]; orders: Order[]; plates: Dish[];
  returns: { at: number; plate: Dish }[]; loose: Loose[]; flights: Flight[];
  clean: Dish[]; tool: boolean; next: number; issued: number; stats: KitchenStats;
  rail?: { index: number; home: number; target: number; next: number; warned: boolean };
  notice?: { text: string; at: number; kind: "good" | "warn" };
};
export type Chef = {
  team: number; item?: Item; focus?: number; working?: number; feedback?: { text: string; at: number; kind: "good" | "warn" };
  prep: number; cook: number; wash: number; serve: number; fire: number;
};
export type KitchenState = { map: string; mode: KitchenMode; kitchens: Kitchen[]; chefs: Record<number, Chef>; serial: number; menu: Recipe[]; seed: number; size: number; practice: boolean };
export type KitchenResult = { map: string; mode: KitchenMode; teams: KitchenStats[]; chefs: Record<number, Pick<Chef, "team" | "prep" | "cook" | "wash" | "serve" | "fire">> };
export type StationReadout = {
  label: string;
  progress: number;
  tone: "work" | "ready" | "danger";
  action?: string;
};
export type KitchenHud = {
  item?: Item;
  hint: string;
  time: number;
  score: number;
  cool: number;
  feedback?: Chef["feedback"];
  station?: StationReadout;
};

const radius = 15;
const isFood = (item?: Item): item is Food => !!item && "stage" in item;
const isPlate = (item?: Item): item is Dish => item?.kind === "plate";
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value: number, max: number) => Math.max(radius, Math.min(max - radius, value));
export const itemName = (item?: Item) => !item ? "Tay trống" : isFood(item)
  ? ingredients[item.kind].name + ({ raw: "", cut: " đã thái", cooked: " đã nấu", burnt: " bị cháy" })[item.stage]
  : item.kind === "tool" ? "Bình chữa cháy" : item.dirty ? "Đĩa bẩn" : item.steps.length ? "Đĩa có món" : "Đĩa sạch";

export function matches(plate: Dish, recipe: Recipe) {
  const steps = recipes[recipe].steps;
  return !plate.dirty && plate.steps.length === steps.length &&
    steps.every(step => plate.steps.some(part => step.ingredient === part.ingredient && step.stage === part.stage));
}

function issue(state: KitchenState, room: Kitchen, time: number) {
  const index = room.issued++;
  const recipe = state.menu[(index < state.menu.length ? index : state.seed + index * 7 + Math.floor(index / state.menu.length)) % state.menu.length];
  const life = recipes[recipe].steps.length > 1 ? 76 : 61;
  room.orders.push({ id: index, recipe, due: time + life, life });
}

export function setupKitchen(w: World, mapId?: string, mode: KitchenMode = "coop", practice = false) {
  const map = kitchenById(mapId);
  const teams = mode === "battle" && !practice ? 2 : 1;
  const size = Math.ceil(w.players.length / teams);
  const state: KitchenState = {
    map: map.id, mode, size, practice, seed: Math.floor(random(w) * 1000), serial: 0,
    chefs: Object.fromEntries(w.players.map((p, i) => [p.id, { team: i % teams, prep: 0, cook: 0, wash: 0, serve: 0, fire: 0 }])),
    menu: [...map.menu],
    kitchens: [],
  };
  for (let i = 0; i < teams; i++) {
    const plan = layout(size, map.id);
    const room: Kitchen = {
      ...plan, orders: [], returns: [], loose: [], flights: [], plates: [], tool: true, issued: 0, next: 20,
      clean: Array.from({ length: Math.max(3, Math.ceil(size / 2)) }, () => ({ id: ++state.serial, kind: "plate", dirty: false, steps: [] })),
      stats: { score: 0, served: 0, missed: 0, tips: 0, combo: 0, best: 0, stars: 0 },
    };
    if (map.id === "garden-lodge") {
      const index = room.stations.findIndex(s => s.kind === "counter" && s.y < plan.height - tile);
      const home = room.stations[index].x;
      room.rail = { index, home, target: home, next: 24, warned: false };
    }
    issue(state, room, 0);
    issue(state, room, 0);
    state.kitchens.push(room);
    w.players.filter(p => state.chefs[p.id].team === i).forEach((p, j) => {
      const slots = Math.ceil(size / 2);
      const top = j < slots;
      p.x = room.width * (.17 + .66 * ((j % slots + .5) / slots));
      p.y = top ? tile * 1.76 : room.height - tile * 1.76;
      p.fx = 0;
      p.fy = top ? -1 : 1;
    });
  }
  w.kitchen = state;
  w.limit = practice || mode === "endless" ? Number.MAX_SAFE_INTEGER : 300;
}

function blocked(room: Kitchen, x: number, y: number) {
  return room.stations.some(s => {
    const dx = Math.max(0, Math.abs(s.x - x) - half);
    const dy = Math.max(0, Math.abs(s.y - y) - half);
    return dx * dx + dy * dy < radius * radius;
  });
}
// A continuous edge for each contiguous row. Sweep each axis to contact so
// an inward component of walking or Dash never cancels tangential movement.
function slide(
  room: Kitchen,
  axis: "x" | "y",
  from: number,
  cross: number,
  delta: number,
) {
  const across = axis === "x" ? "y" : "x";
  let target = clamp(from + delta, axis === "x" ? room.width : room.height);
  for (const station of room.stations) {
    const offset = Math.max(0, Math.abs(cross - station[across]) - half);
    if (offset >= radius - 1e-7) continue;
    const extent = half + Math.sqrt(radius * radius - offset * offset);
    const low = station[axis] - extent,
      high = station[axis] + extent;
    if (delta > 0 && from <= low + 1e-7) target = Math.min(target, low);
    if (delta < 0 && from >= high - 1e-7) target = Math.max(target, high);
  }
  return target;
}
function walk(p: Body, room: Kitchen, dx: number, dy: number) {
  const x = slide(room, "x", p.x, p.y, dx);
  if (Math.abs(x - clamp(p.x + dx, room.width)) > 1e-7) p.vx = 0;
  p.x = x;
  const y = slide(room, "y", p.y, p.x, dy);
  if (Math.abs(y - clamp(p.y + dy, room.height)) > 1e-7) p.vy = 0;
  p.y = y;
}
function focus(p: Body, room: Kitchen) {
  let best = Infinity;
  let index: number | undefined;
  room.stations.forEach((s, i) => {
    const dx = s.x - p.x, dy = s.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 90) return;
    const facing = (p.fx * dx + p.fy * dy) / d;
    const score = d - 45 * facing;
    if ((facing > .18 || d < 62) && score < best) {
      best = score;
      index = i;
    }
  });
  return index;
}
function message(chef: Chef, w: World, text: string, kind: "good" | "warn" = "good") {
  chef.feedback = { text, kind, at: w.t };
}
function add(plate: Dish, food: Food) {
  if (plate.dirty || food.stage === "raw" || food.stage === "burnt") return false;
  if (plate.steps.some(step => step.ingredient === food.kind)) return false;
  plate.steps.push({ ingredient: food.kind, stage: food.stage });
  return true;
}
function serve(w: World, room: Kitchen, chef: Chef, plate: Dish) {
  const index = room.orders.findIndex(order => matches(plate, order.recipe));
  if (index < 0) {
    if (!w.kitchen?.practice) room.stats.score -= 10;
    room.stats.combo = 0;
    room.notice = { text: w.kitchen?.practice ? "Món chưa khớp đơn" : "Món sai · −10", at: w.t, kind: "warn" };
    message(chef, w, "Món chưa khớp đơn", "warn");
    return;
  }
  const [order] = room.orders.splice(index, 1);
  const stats = room.stats;
  const tip = Math.max(0, Math.floor((order.due - w.t) / order.life * 15));
  stats.combo = index === 0 ? stats.combo + 1 : 0;
  stats.best = Math.max(stats.best, stats.combo);
  stats.tips += tip;
  stats.served++;
  const points = recipes[order.recipe].points + tip + Math.min(5, stats.combo) * 3;
  if (!w.kitchen?.practice) stats.score += points;
  chef.serve++;
  delete chef.item;
  plate.steps = [];
  plate.dirty = true;
  room.returns.push({ plate, at: w.t + 3 });
  room.notice = { text: recipes[order.recipe].name + (w.kitchen?.practice ? " · Đã phục vụ" : " · +" + points), at: w.t, kind: "good" };
  message(chef, w, "Đã phục vụ");
}

function pick(w: World, state: KitchenState, room: Kitchen, chef: Chef, p: Body, station?: Station) {
  const looseIndex = room.loose.findIndex(loose => distance(loose, p) < 39);
  if (!chef.item && looseIndex >= 0) {
    chef.item = room.loose.splice(looseIndex, 1)[0].item;
    return;
  }
  if (!station || station.fire !== undefined) return;
  const { kind, item } = station;
  const held = chef.item;
  if (!held) {
    if (kind in ingredients) chef.item = { id: ++state.serial, kind: kind as Ingredient, stage: "raw" };
    else if (kind === "plate") chef.item = room.clean.pop();
    else if (kind === "dirty") chef.item = room.plates.pop();
    else if (kind === "extinguisher" && room.tool) {
      chef.item = { kind: "tool", id: ++state.serial };
      room.tool = false;
    } else if (item && (kind !== "stove" || !isFood(item) || item.stage !== "cut")) {
      chef.item = item;
      delete station.item;
      station.progress = 0;
    }
    if (chef.item) message(chef, w, itemName(chef.item));
    else if (kind === "plate") message(chef, w, "Hết đĩa sạch", "warn");
    return;
  }
  if (kind === "serve" && isPlate(held) && !held.dirty && held.steps.length) return serve(w, room, chef, held);
  if (kind === "bin" && isFood(held)) {
    delete chef.item;
    return;
  }
  if (kind === "bin" && isPlate(held) && !held.dirty && held.steps.length) {
    held.steps = [];
    return;
  }
  if (kind === "extinguisher" && held.kind === "tool") {
    room.tool = true;
    delete chef.item;
    return;
  }
  if (kind === "plate" && isPlate(held) && !held.dirty && !held.steps.length) {
    room.clean.push(held);
    delete chef.item;
    return;
  }
  if (!item && (
    kind === "counter" || kind === "assembly" ||
    (kind === "board" && isFood(held) && held.stage === "raw") ||
    (kind === "stove" && isFood(held) && held.stage === "cut" && held.kind !== "lettuce") ||
    (kind === "sink" && isPlate(held) && held.dirty)
  )) {
    station.item = held;
    station.progress = 0;
    delete chef.item;
    if (kind === "stove") chef.cook++;
    return;
  }
  if ((kind === "assembly" || kind === "counter") && isFood(held) && isPlate(item) && add(item, held)) {
    delete chef.item;
    message(chef, w, "Đã thêm vào đĩa");
    return;
  }
  if ((kind === "assembly" || kind === "counter" || kind === "board" || kind === "stove") &&
    isPlate(held) && isFood(item) && add(held, item)) {
    delete station.item;
    station.progress = 0;
    message(chef, w, "Đã thêm vào đĩa");
    return;
  }
  message(chef, w, "Không thể đặt vào đây", "warn");
}

function work(w: World, chef: Chef, station: Station, index: number, dt: number) {
  if (station.fire !== undefined) {
    if (chef.item?.kind !== "tool") return;
    chef.working = index;
    station.extinguish = (station.extinguish ?? 0) + dt;
    if (station.extinguish >= fireTime) {
      delete station.fire;
      delete station.extinguish;
      chef.fire++;
      message(chef, w, "Đã dập lửa");
    }
    return;
  }
  const item = station.item;
  if (chef.item) return;
  if (station.kind === "board" && isFood(item) && item.stage === "raw") {
    chef.working = index;
    station.progress = (station.progress ?? 0) + dt;
    if (station.progress >= ingredients[item.kind].prep) {
      item.stage = "cut";
      chef.prep++;
      message(chef, w, "Đã thái xong");
    }
  } else if (station.kind === "sink" && isPlate(item) && item.dirty) {
    chef.working = index;
    station.progress = (station.progress ?? 0) + dt;
    if (station.progress >= washTime) {
      item.dirty = false;
      chef.wash++;
      message(chef, w, "Đĩa đã sạch");
    }
  }
}

function moveChef(p: Body, input: Input, w: World, dt: number) {
  const state = w.kitchen!;
  const chef = state.chefs[p.id],
    room = state.kitchens[chef.team];
  chef.working = undefined;
  if (!p.online && !p.bot) {
    p.vx = p.vy = 0;
    chef.focus = undefined;
    if (chef.item) {
      room.loose.push({ item: chef.item, x: p.x, y: p.y });
      delete chef.item;
    }
    return;
  }
  const { sx, sy, skew } = kitchenProjection;
  const iy = input.y / sy;
  const ix = (input.x - iy * skew) / sx;
  const len = Math.hypot(ix, iy);
  const strength = Math.min(1, Math.hypot(input.x, input.y));
  p.cool = Math.max(0, p.cool - dt);
  p.dash = Math.max(0, p.dash - dt);
  if (len > 0.08 && !p.dash) {
    p.fx = ix / len;
    p.fy = iy / len;
  }
  if (input.kitchenDash && !p.cool) {
    p.cool = 1.5;
    p.dash = 0.16;
  }
  const ease = 1 - Math.exp(-dt * 19);
  const running = chef.item ? 209 : 234;
  p.vx = p.dash
    ? 530 * p.fx
    : p.vx + ((running * ix * strength) / (len || 1) - p.vx) * ease;
  p.vy = p.dash
    ? 530 * p.fy
    : p.vy + ((running * iy * strength) / (len || 1) - p.vy) * ease;
  walk(p, room, p.vx * dt, p.vy * dt);
  const target = (chef.focus = focus(p, room));
  const station = target === undefined ? undefined : room.stations[target];
  if (input.action) pick(w, state, room, chef, p, station);
  if (input.kitchenWork && station && target !== undefined)
    work(w, chef, station, target, dt);
  if (
    input.kitchenThrow &&
    isFood(chef.item) &&
    (chef.item.stage === "raw" || chef.item.stage === "cut")
  ) {
    room.flights.push({
      item: chef.item,
      x: p.x,
      y: p.y,
      vx: p.fx * 405,
      vy: p.fy * 405,
      started: w.t,
    });
    delete chef.item;
  }
}

function update(w: World, dt: number) {
  const state = w.kitchen!;
  state.kitchens.forEach((room, team) => {
    const players = w.players.filter(
      (p) => state.chefs[p.id].team === team && (p.online || p.bot),
    );
    players.forEach((a, i) =>
      players.slice(i + 1).forEach((b) => {
        const d = distance(a, b);
        if (d >= 30) return;
        const dx = d ? (b.x - a.x) / d : 1,
          dy = d ? (b.y - a.y) / d : 0;
        const nudge = (30 - d) * 0.35;
        walk(a, room, -dx * nudge, -dy * nudge);
        walk(b, room, dx * nudge, dy * nudge);
      }),
    );
    const rail = room.rail;
    if (rail) {
      const station = room.stations[rail.index];
      if (w.t >= rail.next - 4 && !rail.warned) {
        rail.warned = true;
        room.notice = {
          text: "Bàn trung chuyển sắp di chuyển",
          at: w.t,
          kind: "warn",
        };
      }
      if (w.t >= rail.next) {
        rail.target = rail.target === rail.home ? rail.home + tile : rail.home;
        rail.next += 32;
        rail.warned = false;
      }
      const direction = Math.sign(rail.target - station.x);
      const x =
        station.x +
        direction * Math.min(Math.abs(rail.target - station.x), dt * 42);
      if (
        !players.some((p) => {
          const dx = Math.max(0, Math.abs(p.x - x) - half);
          const dy = Math.max(0, Math.abs(p.y - station.y) - half);
          return dx * dx + dy * dy < radius * radius;
        })
      )
        station.x = x;
    }
    for (const station of room.stations) {
      const item = station.item;
      if (
        station.kind === "stove" &&
        isFood(item) &&
        item.stage !== "burnt" &&
        station.fire === undefined
      ) {
        station.progress = (station.progress ?? 0) + dt;
        if (station.progress >= burningTime) {
          item.stage = "burnt";
          station.fire = w.t;
          room.notice = {
            text: "Cháy bếp! Lấy bình chữa cháy",
            at: w.t,
            kind: "warn",
          };
        } else if (item.stage === "cut" && station.progress >= cookingTime)
          item.stage = "cooked";
      }
      if (
        station.fire !== undefined &&
        w.t - station.fire >= 11 &&
        station.item
      ) {
        const other = room.stations.find(
          (s) =>
            s.fire === undefined &&
            s.kind === "stove" &&
            isFood(s.item) &&
            s.item.stage !== "burnt" &&
            distance(s, station) <= tile + 1,
        );
        if (other && isFood(other.item)) {
          other.item.stage = "burnt";
          other.fire = w.t;
        }
      }
    }
    room.flights = room.flights.filter((flight) => {
      const x = clamp(flight.x + flight.vx * dt, room.width);
      const y = clamp(flight.y + flight.vy * dt, room.height);
      const elapsed = w.t - flight.started;
      if (elapsed > 0.1) {
        const catcher = players.find(
          (p) => !state.chefs[p.id].item && distance(p, { x, y }) < 24,
        );
        if (catcher) {
          const chef = state.chefs[catcher.id];
          chef.item = flight.item;
          message(chef, w, "Đã bắt nguyên liệu");
          return false;
        }
      }
      const station = room.stations.find(
        (s) => Math.abs(s.x - x) < half && Math.abs(s.y - y) < half,
      );
      if (
        station &&
        elapsed > 0.18 &&
        !station.item &&
        station.fire === undefined &&
        (station.kind === "counter" ||
          station.kind === "assembly" ||
          (station.kind === "board" && flight.item.stage === "raw") ||
          (station.kind === "stove" &&
            flight.item.stage === "cut" &&
            flight.item.kind !== "lettuce"))
      ) {
        station.item = flight.item;
        station.progress = 0;
        return false;
      }
      if (!blocked(room, x, y)) {
        flight.x = x;
        flight.y = y;
      }
      if (elapsed < 0.48) return true;
      room.loose.push({ item: flight.item, x: flight.x, y: flight.y });
      return false;
    });
    room.returns = room.returns.filter((entry) => {
      if (entry.at > w.t) return true;
      room.plates.push(entry.plate);
      return false;
    });
    if (state.practice) for (const order of room.orders) order.due += dt;
    const overdue = room.orders.filter((order) => order.due <= w.t).length;
    if (overdue) {
      room.stats.missed += overdue;
      room.stats.score -= overdue * 15;
      room.stats.combo = 0;
      room.orders = room.orders.filter((order) => order.due > w.t);
      room.notice = {
        text: "Đơn quá hạn · −" + overdue * 15,
        at: w.t,
        kind: "warn",
      };
    }
    const burst = state.mode === "chaos" && w.t % 46 >= 35;
    if (
      state.mode === "chaos" &&
      Math.floor(w.t / 46) * 46 + 31 >= w.t - dt &&
      Math.floor(w.t / 46) * 46 + 31 < w.t
    )
      room.notice = { text: "Sắp có đợt khách đông!", at: w.t, kind: "warn" };
    if (
      w.t >= room.next &&
      room.orders.length < Math.min(6, 2 + Math.ceil(state.size / 3))
    ) {
      issue(state, room, w.t);
      room.next =
        w.t +
        (burst
          ? 5
          : state.mode === "endless"
            ? Math.max(5, 17 - w.t / 65)
            : Math.max(10, 23 - state.size));
    }
    if (!state.practice && state.mode === "endless" && room.stats.missed >= 5)
      w.done = true;
    const base = (state.map === "garden-lodge" ? 135 : 110) + state.size * 13;
    room.stats.stars = [base, base * 2, base * 3.5].filter(
      (score) => room.stats.score >= score,
    ).length;
  });
}

export function stationReadout(station?: Station): StationReadout | undefined {
  if (!station) return;
  const progress = station.progress ?? 0;
  if (station.fire !== undefined)
    return {
      label: "Cháy bếp",
      progress: (station.extinguish ?? 0) / fireTime,
      tone: "danger",
      action: "DẬP LỬA",
    };
  if (station.kind === "stove" && isFood(station.item)) {
    if (progress < cookingTime)
      return {
        label: "Đang nấu",
        progress: progress / cookingTime,
        tone: "work",
      };
    const remaining = Math.max(
      0,
      1 - (progress - cookingTime) / (burningTime - cookingTime),
    );
    return {
      label: remaining < 0.5 ? "Sắp cháy" : "Món đã chín",
      progress: remaining,
      tone: remaining < 0.5 ? "danger" : "ready",
    };
  }
  if (station.kind === "board" && isFood(station.item)) {
    if (station.item.stage !== "raw")
      return { label: "Đã thái xong", progress: 1, tone: "ready" };
    return {
      label: "Thái nguyên liệu",
      progress: progress / ingredients[station.item.kind].prep,
      tone: "work",
      action: "THÁI",
    };
  }
  if (station.kind === "sink" && isPlate(station.item)) {
    if (!station.item.dirty)
      return { label: "Đĩa đã sạch", progress: 1, tone: "ready" };
    return {
      label: "Rửa đĩa",
      progress: progress / washTime,
      tone: "work",
      action: "RỬA",
    };
  }
}
export function kitchenHud(w: World, id: number): KitchenHud | undefined {
  const state = w.kitchen,
    chef = state?.chefs[id];
  if (!state || !chef) return;
  const room = state.kitchens[chef.team];
  const station =
    chef.focus === undefined ? undefined : room.stations[chef.focus];
  const player = w.players.find((p) => p.id === id);
  return {
    item: chef.item,
    hint: station ? stationNames[station.kind] : "Hướng về một trạm",
    station: stationReadout(station),
    feedback:
      chef.feedback && w.t - chef.feedback.at < 2.4 ? chef.feedback : undefined,
    score: room.stats.score,
    cool: player?.cool ?? 0,
    time: Math.ceil(
      Math.max(
        0,
        state.practice || state.mode === "endless" ? w.t : w.limit - w.t,
      ),
    ),
  };
}

export const animalKitchen: Module = {
  id: "animal-kitchen", title: "Animal Kitchen", description: "Cùng thái, nấu và ra món trước khi khách mất kiên nhẫn.",
  action: "NHẶT / ĐẶT", icon: "1f451", min: 2, max: 12, seconds: 300, playerCollision: false,
  init: setupKitchen, move: moveChef, update,
  rank: (p, w) => w.kitchen!.kitchens[w.kitchen!.chefs[p.id].team].stats.score,
};

type BotPoint = { x: number; y: number };
const stationReach = half + radius + 3;
const directions = [
  { x: 0, y: 1 },
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: -1, y: 0 },
];

function clearKitchenPath(room: Kitchen, from: BotPoint, to: BotPoint) {
  const steps = Math.ceil(distance(from, to) / 16);
  for (let i = 1; i <= steps; i++) {
    if (
      blocked(
        room,
        from.x + ((to.x - from.x) * i) / steps,
        from.y + ((to.y - from.y) * i) / steps,
      )
    )
      return false;
  }
  return true;
}

function kitchenWaypoint(
  room: Kitchen,
  from: BotPoint,
  goal: BotPoint,
): BotPoint {
  if (clearKitchenPath(room, from, goal)) return goal;
  // Counter rows leave a lane along each wall. Try both ends of the room.
  const lanes = [radius + 3, room.width - radius - 3];
  for (const x of lanes.sort(
    (a, b) =>
      Math.abs(from.x - a) +
      Math.abs(goal.x - a) -
      Math.abs(from.x - b) -
      Math.abs(goal.x - b),
  )) {
    const entry = { x, y: from.y },
      exit = { x, y: goal.y };
    if (
      !clearKitchenPath(room, entry, exit) ||
      !clearKitchenPath(room, exit, goal)
    )
      continue;
    if (Math.abs(from.x - x) < 22 || clearKitchenPath(room, from, exit))
      return exit;
    if (clearKitchenPath(room, from, entry)) return entry;
  }
  // The widest layouts have side counters, so go around the middle row inside them.
  for (const x of [tile * 1.72, room.width - tile * 1.72]) {
    const entry = { x, y: from.y },
      exit = { x, y: goal.y };
    if (
      clearKitchenPath(room, entry, exit) &&
      clearKitchenPath(room, exit, goal)
    ) {
      if (Math.abs(from.x - x) < 18 || clearKitchenPath(room, from, exit))
        return exit;
      if (clearKitchenPath(room, from, entry)) return entry;
    }
  }
  return goal;
}

export function kitchenBot(w: World, p: Body): Input {
  const state = w.kitchen!;
  const chef = state.chefs[p.id],
    room = state.kitchens[chef.team];
  const held = chef.item;
  const find = (
    kind: StationKind,
    accept: (s: Station) => boolean = () => true,
  ) =>
    room.stations
      .filter((s) => s.kind === kind && accept(s))
      .sort((a, b) => distance(a, p) - distance(b, p))[0];
  const dishes = room.stations.filter(
    (s) =>
      (s.kind === "assembly" || s.kind === "counter") &&
      isPlate(s.item) &&
      !s.item.dirty,
  );
  const order =
    room.orders.find((o) =>
      dishes.some((s) => matches(s.item as Dish, o.recipe)),
    ) ?? room.orders[0];
  const dish = dishes.find(
    (s) =>
      order &&
      (s.item as Dish).steps.every((part) =>
        (recipes[order.recipe].steps as readonly Step[]).some(
          (step) =>
            step.ingredient === part.ingredient && step.stage === part.stage,
        ),
      ),
  );
  const step =
    order &&
    (recipes[order.recipe].steps as readonly Step[]).find(
      (part) =>
        !(dish?.item as Dish | undefined)?.steps.some(
          (added) => added.ingredient === part.ingredient,
        ),
    );
  const empty = (s: Station) => !s.item && s.fire === undefined;
  const board = room.stations.find(
    (s) =>
      s.kind === "board" && isFood(s.item) && s.item.kind === step?.ingredient,
  );
  const stove = room.stations.find(
    (s) =>
      s.kind === "stove" &&
      isFood(s.item) &&
      s.item.kind === step?.ingredient &&
      s.fire === undefined,
  );
  const sink = find("sink", (s) => !!s.item) ?? find("sink");
  const freeBoard = find("board", empty);
  const fire = find("stove", (s) => s.fire !== undefined);
  let station: Station | undefined;
  let working = false;

  if (held?.kind === "tool") {
    station = fire ?? find("extinguisher");
    working = !!fire;
  } else if (isPlate(held)) {
    station = held.dirty
      ? find("sink", empty)
      : room.orders.some((o) => matches(held, o.recipe))
        ? find("serve")
        : (find("assembly", empty) ?? find("counter", empty));
  } else if (isFood(held)) {
    station =
      held.stage === "burnt" || held.kind !== step?.ingredient
        ? find("bin")
        : held.stage === "raw"
          ? (freeBoard ?? find("bin"))
          : held.stage === "cut" && step.stage === "cooked"
            ? find("stove", empty)
            : dish;
  } else if (fire && room.tool) {
    station = find("extinguisher");
  } else if (dish && !step) {
    station = dish;
  } else if (!dish && order && room.clean.length) {
    station = find("plate");
  } else if (!dish && sink?.item) {
    station = sink;
    working = isPlate(sink.item) && sink.item.dirty;
  } else if (!dish && room.plates.length) {
    station = find("dirty");
  } else if (step) {
    if (stove) {
      if (isFood(stove.item) && stove.item.stage !== "cut") station = stove;
      else if (sink?.item) {
        station = sink;
        working = isPlate(sink.item) && sink.item.dirty;
      }
    } else if (board) {
      station = board;
      working = isFood(board.item) && board.item.stage === "raw";
    } else {
      station = freeBoard
        ? find(step.ingredient)
        : find(
            "board",
            (s) => isFood(s.item) && s.item.kind !== step.ingredient,
          );
    }
  }

  if (!station) return { x: 0, y: 0, action: false };
  const approach = directions
    .map((d) => ({
      x: station.x + d.x * stationReach,
      y: station.y + d.y * stationReach,
    }))
    .filter(
      (q) =>
        q.x >= radius &&
        q.y >= radius &&
        q.x <= room.width - radius &&
        q.y <= room.height - radius &&
        !blocked(room, q.x, q.y),
    )
    .sort((a, b) => distance(p, a) - distance(p, b))[0];
  if (!approach) return { x: 0, y: 0, action: false };
  const reach = distance(p, station);
  const facingStation =
    room.stations[
      focus(
        {
          ...p,
          fx: (station.x - p.x) / reach,
          fy: (station.y - p.y) / reach,
        },
        room,
      ) ?? -1
    ] === station;
  const ready = (reach < 67 && facingStation) || distance(p, approach) < 10;
  const goal = ready ? station : kitchenWaypoint(room, p, approach);
  const dx = goal.x - p.x,
    dy = goal.y - p.y;
  const length = Math.hypot(dx, dy) || 1;
  const { sx, sy, skew } = kitchenProjection;
  const x = (dx * sx + dy * skew) / length,
    y = (dy * sy) / length;
  const strength = ready ? 0.32 : Math.min(1, Math.max(0.15, length / 24));
  const focused =
    ready &&
    room.stations[
      focus({ ...p, fx: dx / length, fy: dy / length }, room) ?? -1
    ] === station;
  return {
    x: x * strength,
    y: y * strength,
    action: focused && !working,
    kitchenWork: focused && working,
  };
}
