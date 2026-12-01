export const kitchens = [
  { id: "little-bistro", title: "Little Bistro", hint: "Salad và súp nấm · Dễ · 2–12 đầu bếp", floor: "#edbd85", tile: "#e5ad75", trim: "#478679", menu: ["salad", "tomatoSalad", "soup"] },
  { id: "garden-lodge", title: "Garden Lodge", hint: "Salad cà chua và súp nấm · Vừa · Bàn trung chuyển di động", floor: "#bbbca7", tile: "#abb79b", trim: "#726095", menu: ["tomatoSalad", "soup", "gardenSoup"] },
] as const;
export const kitchenById = (id?: string) => kitchens.find(kitchen => kitchen.id === id) ?? kitchens[0];

export const modes = {
  coop: "Cùng vào bếp",
  battle: "Đấu bếp",
  endless: "Vô tận",
  chaos: "Bếp náo loạn",
} as const;
export type KitchenMode = keyof typeof modes;

export const ingredients = {
  lettuce: { name: "Xà lách", color: "#76c449", prep: 1.45 },
  tomato: { name: "Cà chua", color: "#ee5d46", prep: 1.65 },
  mushroom: { name: "Nấm", color: "#c18d67", prep: 1.5 },
} as const;
export type Ingredient = keyof typeof ingredients;
export type Step = { ingredient: Ingredient; stage: "cut" | "cooked" };
export const recipes = {
  salad: { name: "Salad xanh", color: "#8dcf58", points: 35, steps: [{ ingredient: "lettuce", stage: "cut" }] },
  tomatoSalad: { name: "Salad cà chua", color: "#f37b54", points: 55, steps: [{ ingredient: "lettuce", stage: "cut" }, { ingredient: "tomato", stage: "cut" }] },
  soup: { name: "Súp nấm", color: "#ca8f58", points: 55, steps: [{ ingredient: "mushroom", stage: "cooked" }] },
  gardenSoup: { name: "Súp vườn", color: "#eaa35b", points: 85, steps: [{ ingredient: "mushroom", stage: "cooked" }, { ingredient: "tomato", stage: "cooked" }] },
} as const satisfies Record<string, { name: string; color: string; points: number; steps: readonly Step[] }>;
export type Recipe = keyof typeof recipes;
export type StationKind = Ingredient | "board" | "stove" | "plate" | "assembly" | "serve" | "dirty" | "sink" | "bin" | "extinguisher" | "counter";
export const stationNames: Record<StationKind, string> = {
  lettuce: "Xà lách",
  tomato: "Cà chua",
  mushroom: "Nấm",
  board: "Thớt",
  stove: "Bếp nấu",
  plate: "Đĩa sạch",
  assembly: "Bày món",
  serve: "Ra món",
  dirty: "Trả đĩa",
  sink: "Rửa đĩa",
  bin: "Thùng rác",
  extinguisher: "Bình chữa cháy",
  counter: "Bàn chờ",
};
export const tile = 76;
export const counterHalf = tile / 2;
export const kitchenProjection = { sx: 0.88, sy: 0.68, skew: -0.19 };
export const cookingTime = 5;
export const burningTime = 8;
export const washTime = 2.2;
export const fireTime = 1.3;

export function layout(count: number, id?: string) {
  const cols = count <= 3 ? 10 : count <= 5 ? 12 : count <= 8 ? 14 : 16;
  const rows = count <= 5 ? 7 : 8;
  const stations: { kind: StationKind; x: number; y: number }[] = [];
  const row = (y: number, kinds: StationKind[]) => {
    const start = Math.floor((cols - kinds.length) / 2);
    kinds.forEach((kind, i) => stations.push({ kind, x: (start + i + .5) * tile, y: (y + .5) * tile }));
  };
  row(0, ["lettuce", "tomato", "mushroom", "board", "board", "stove", "stove", "extinguisher", "bin"]);
  row(rows - 1, ["dirty", "sink", "plate", "assembly", "assembly", "counter", "serve"]);
  if (count >= 4) row(id === "garden-lodge" ? 4 : 3, ["lettuce", "tomato", "mushroom", "board", "stove", "counter"]);
  else if (id === "garden-lodge") row(3, ["board", "counter"]);
  if (count >= 6) {
    stations.push({ kind: "sink", x: tile / 2, y: 2.5 * tile }, { kind: "plate", x: tile / 2, y: 3.5 * tile },
      { kind: "serve", x: (cols - .5) * tile, y: 3.5 * tile }, { kind: "assembly", x: (cols - .5) * tile, y: 4.5 * tile });
  }
  if (count >= 9) {
    stations.push({ kind: "board", x: tile / 2, y: 4.5 * tile }, { kind: "stove", x: (cols - .5) * tile, y: 2.5 * tile });
  }
  return { width: cols * tile, height: rows * tile, stations };
}
