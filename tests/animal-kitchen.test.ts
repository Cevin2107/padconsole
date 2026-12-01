import { expect, test } from "vitest";
import {
  animalKitchen,
  matches,
  setupKitchen,
  stationReadout,
} from "../games/animal-kitchen";
import {
  burningTime,
  cookingTime,
  counterHalf,
  fireTime,
  ingredients,
  kitchenProjection,
  tile,
  washTime,
  type StationKind,
} from "../games/animal-kitchen/config";
import { neutral, type Input, type World } from "../packages/shared/model";
import { newWorld, tick } from "../packages/shared/physics";

function start(count = 4) {
  return newWorld(Array.from({ length: count }, (_, id) => ({ id, name: "Chef " + id, online: true, ready: true })), "Đảo nổi", 45, animalKitchen);
}
function at(w: World, kind: StationKind, id = 0) {
  const state = w.kitchen!;
  const s = state.kitchens[state.chefs[id].team].stations.find(s => s.kind === kind)!;
  Object.assign(w.players[id], { x: s.x, y: s.y < 80 ? s.y + 55 : s.y - 55, fx: 0, fy: s.y < 80 ? -1 : 1, vx: 0, vy: 0 });
  return s;
}
function input(w: World, value: Partial<Input>, id = 0, dt = 1 / 60) {
  tick(w, animalKitchen, new Map([[id, { ...neutral(), ...value }]]), dt);
}
const pick = (w: World, id = 0) => input(w, { action: true }, id);
const work = (w: World, seconds: number, id = 0) => {
  for (let i = 0; i <= seconds * 60; i++) input(w, { kitchenWork: true }, id);
};

test("Dash slides across adjacent counter seams even while aimed into the row", () => {
  const w = start(2);
  const kitchen = w.kitchen!.kitchens[0];
  const [chef, spare] = w.players;
  spare.online = false;
  const [first, next] = kitchen.stations;
  const contact = first.y + counterHalf + 15;
  Object.assign(chef, { x: first.x + 15, y: contact, vx: 0, vy: 0 });
  input(w, { x: 1, y: -0.23, kitchenDash: true });
  for (let i = 0; i < 13; i++) input(w, { x: 1, y: -0.23 });
  expect(chef.x).toBeGreaterThan(next.x + 6);
  expect(chef.y).toBeCloseTo(contact, 5);
  input(w, { x: 0, y: -1 }, 0, 1);
  expect(chef.y).toBeGreaterThanOrEqual(contact);
});

test("Dash also slides along adjacent side counters in the projected camera direction", () => {
  const w = start(6);
  const room = w.kitchen!.kitchens[0];
  const [chef, ...spares] = w.players;
  spares.forEach((p) => {
    p.online = false;
  });
  const side = room.stations.filter((station) => station.x === tile / 2);
  const contact = side[0].x + counterHalf + 15;
  Object.assign(chef, { x: contact, y: side[0].y + 15, vx: 0, vy: 0 });
  input(w, {
    x: kitchenProjection.skew - 0.15,
    y: kitchenProjection.sy,
    kitchenDash: true,
  });
  for (let i = 0; i < 13; i++)
    input(w, { x: kitchenProjection.skew - 0.15, y: kitchenProjection.sy });
  expect(chef.y).toBeGreaterThan(side[1].y + 6);
  expect(chef.x).toBeCloseTo(contact, 0);
});

test("station feedback reports prep and fire progress to the controller", () => {
  const prep = stationReadout({
    kind: "board",
    x: 0,
    y: 0,
    progress: 0.5,
    item: { id: 1, kind: "tomato", stage: "raw" },
  });
  expect(prep).toMatchObject({
    label: "Thái nguyên liệu",
    tone: "work",
    action: "THÁI",
  });
  expect(prep?.progress).toBeCloseTo(0.5 / ingredients.tomato.prep);
  expect(
    stationReadout({ kind: "stove", x: 0, y: 0, fire: 1, extinguish: 0.65 }),
  ).toMatchObject({ label: "Cháy bếp", progress: 0.5, tone: "danger" });
});

test("salad requires chopped produce, serves for points, and recycles the same finite plate", () => {
  const w = start();
  const { kitchens: [room], chefs } = w.kitchen!;
  at(w, "lettuce");
  pick(w);
  const board = at(w, "board");
  pick(w);
  work(w, .5);
  expect(board.progress).toBeGreaterThan(.4);
  expect(board.item).toMatchObject({ stage: "raw" });
  at(w, "board", 1);
  work(w, ingredients.lettuce.prep - .45, 1);
  expect(board.item).toMatchObject({ stage: "cut" });
  at(w, "plate");
  pick(w);
  const id = chefs[0].item!.id;
  at(w, "board");
  pick(w);
  expect(matches(chefs[0].item as Parameters<typeof matches>[0], "salad")).toBe(true);
  expect(matches(chefs[0].item as Parameters<typeof matches>[0], "tomatoSalad")).toBe(false);
  at(w, "serve");
  pick(w);
  expect(room.stats).toMatchObject({ served: 1, combo: 1 });
  expect(room.stats.score).toBeGreaterThan(35);
  input(w, {}, 0, 3.2);
  expect(room.plates[0]).toMatchObject({ id, dirty: true });
  at(w, "dirty");
  pick(w);
  at(w, "sink");
  pick(w);
  work(w, washTime + .05);
  pick(w);
  expect(chefs[0].item).toMatchObject({ id, dirty: false, steps: [] });
  at(w, "plate");
  pick(w);
  expect(room.clean).toHaveLength(3);
});

test("stove cooks, burns, and requires the extinguisher", () => {
  const w = start();
  const chefs = w.kitchen!.chefs;
  at(w, "mushroom");
  pick(w);
  at(w, "board");
  pick(w);
  work(w, ingredients.mushroom.prep);
  pick(w);
  const stove = at(w, "stove");
  pick(w);
  input(w, {}, 0, cookingTime);
  expect(stove.item).toMatchObject({ stage: "cooked" });
  input(w, {}, 0, burningTime - cookingTime);
  expect(stove.item).toMatchObject({ stage: "burnt" });
  expect(stove.fire).toBeDefined();
  work(w, fireTime + .1);
  expect(stove.fire).toBeDefined();
  at(w, "extinguisher");
  pick(w);
  at(w, "stove");
  work(w, fireTime + .1);
  expect(stove.fire).toBeUndefined();
  expect(chefs[0].fire).toBe(1);
});

test("picks, throws, disconnects, and moving stations preserve single ownership", () => {
  const w = start();
  setupKitchen(w, "garden-lodge");
  const { chefs, kitchens: [room] } = w.kitchen!;
  const plate = at(w, "plate");
  Object.assign(w.players[1], { ...w.players[0], id: 1 });
  const last = room.clean.pop()!;
  room.clean.splice(0, room.clean.length, last);
  tick(w, animalKitchen, new Map([0, 1].map(id => [id, { ...neutral(), action: true }])));
  expect(room.clean).toHaveLength(0);
  expect(chefs[0].item?.id).toBe(last.id);
  expect(chefs[1].item).toBeUndefined();
  w.players[0].online = false;
  input(w, {}, 0);
  expect(chefs[0].item).toBeUndefined();
  expect(room.loose.filter(loose => loose.item.id === last.id)).toHaveLength(1);
  w.players[0].online = true;
  Object.assign(w.players[0], { x: plate.x + 150, y: 160, fx: 1, fy: 0 });
  const food = { id: ++w.kitchen!.serial, kind: "tomato", stage: "raw" } as const;
  chefs[0].item = food;
  Object.assign(w.players[2], { x: w.players[0].x + 72, y: 160 });
  input(w, { kitchenThrow: true });
  for (let i = 0; i < 18; i++) input(w, {});
  expect(chefs[2].item).toBe(food);
  const rail = room.stations[room.rail!.index];
  rail.item = last;
  room.loose.length = 0;
  const previousX = rail.x;
  w.t = 24;
  for (let i = 0; i < 130; i++) input(w, {});
  expect(rail.x).toBeGreaterThan(previousX);
  expect(rail.item).toBe(last);
});

test.each([2, 4, 6, 8, 12])("the kitchen scales for %i chefs", count => {
  const w = start(count);
  const room = w.kitchen!.kitchens[0];
  expect(Object.keys(w.kitchen!.chefs)).toHaveLength(count);
  expect(room.stations.filter(station => station.kind === "board").length).toBeGreaterThanOrEqual(count >= 9 ? 4 : count >= 4 ? 3 : 2);
  expect(new Set(w.players.map(p => p.x + "," + p.y)).size).toBe(count);
});

test("battle uses symmetric stations and orders; endless ends after five misses; practice keeps the orders alive", () => {
  const w = start(8);
  setupKitchen(w, undefined, "battle");
  const [a, b] = w.kitchen!.kitchens;
  expect(a.stations).toEqual(b.stations);
  expect(a.orders).toEqual(b.orders);
  expect(new Set([...a.clean, ...b.clean].map(plate => plate.id)).size).toBe(a.clean.length + b.clean.length);
  setupKitchen(w, undefined, "endless");
  for (let i = 0; i < 250 && !w.done; i++) input(w, {}, 0, 1);
  expect(w.done).toBe(true);
  expect(w.kitchen!.kitchens[0].stats.missed).toBeGreaterThanOrEqual(5);
  const practice = start();
  setupKitchen(practice, undefined, "endless", true);
  input(practice, {}, 0, 130);
  expect(practice.kitchen!.kitchens[0].stats).toMatchObject({ score: 0, missed: 0 });
  expect(practice.done).toBe(false);
});
