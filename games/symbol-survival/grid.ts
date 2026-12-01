import { dashSpeed, dashTime, walkSpeed } from "./config";

export type Point = { x: number; y: number };
export type Tile = Point & {
  id: number;
  symbol: number;
  state: "active" | "warning" | "falling" | "missing" | "restoring";
  at: number;
};
export type Grid = { cols: number; rows: number; tiles: Tile[]; scale: number };
export const supported = (tile?: Tile) =>
  tile?.state === "active" || tile?.state === "warning";
export const center = (tile: Tile) => ({ x: tile.x + 0.5, y: tile.y + 0.5 });
export function tileAt(grid: Grid, x: number, y: number) {
  const col = Math.floor(x),
    row = Math.floor(y);
  if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) return;
  if (
    Math.max(Math.abs(x - col - 0.5), Math.abs(y - row - 0.5)) >
    grid.scale / 2
  )
    return;
  return grid.tiles[row * grid.cols + col];
}

const directions = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
export type Route = { tile: Tile; seconds: number; first: Tile; dash: boolean };

export function routes(
  grid: Grid,
  start: Point,
  budget: number,
  dashReady: boolean,
) {
  const from = tileAt(grid, start.x, start.y);
  const best = new Map<number, Route>();
  if (!from || !supported(from)) return best;
  best.set(from.id, { tile: from, seconds: 0, first: from, dash: false });
  const initial =
    Math.hypot(start.x - from.x - 0.5, start.y - from.y - 0.5) / walkSpeed;
  const queue = [
    { tile: from, seconds: initial, first: from, dash: false, used: false },
  ];
  const costs = new Map([[from.id * 2, initial]]);
  while (queue.length) {
    queue.sort((a, b) => b.seconds - a.seconds);
    const next = queue.pop()!;
    if (next.seconds > costs.get(next.tile.id * 2 + Number(next.used))!)
      continue;
    for (const [dx, dy] of directions) {
      const adjacent = tileAt(
        grid,
        next.tile.x + 0.5 + dx,
        next.tile.y + 0.5 + dy,
      );
      const jumping = !supported(adjacent);
      if (jumping && (!dashReady || next.used)) continue;
      const destination = jumping
        ? tileAt(grid, next.tile.x + 0.5 + 2 * dx, next.tile.y + 0.5 + 2 * dy)
        : adjacent;
      if (!destination || !supported(destination)) continue;
      const seconds =
        next.seconds + (jumping ? dashTime : 1 / walkSpeed) + 0.055;
      const used = next.used || jumping;
      const key = destination.id * 2 + Number(used);
      if (seconds > budget || seconds >= (costs.get(key) ?? Infinity)) continue;
      const first = next.tile === from ? destination : next.first;
      const dash = next.tile === from ? jumping : next.dash;
      costs.set(key, seconds);
      queue.push({ tile: destination, seconds, first, dash, used });
      if (seconds < (best.get(destination.id)?.seconds ?? Infinity))
        best.set(destination.id, { tile: destination, seconds, first, dash });
    }
  }
  return best;
}

export const landing = (
  p: Point & { fx: number; fy: number; dash: number },
) => ({
  x: p.x + p.fx * p.dash * dashSpeed,
  y: p.y + p.fy * p.dash * dashSpeed,
});

export function shuffled<T>(items: readonly T[], random: () => number) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const patterns = [
  "random",
  "corridor",
  "island",
  "bridge",
  "zigzag",
  "border",
  "crossroad",
  "scattered",
] as const;

export function restoration(
  grid: Grid,
  count: number,
  round: number,
  random: () => number,
) {
  const available = shuffled(
    grid.tiles.filter((tile) => tile.state === "missing"),
    random,
  );
  const anchors = shuffled(grid.tiles.filter(supported), random);
  const a = anchors[0] ?? grid.tiles[0],
    b = anchors[1] ?? a;
  const near = (tile: Tile) =>
    anchors.reduce(
      (d, anchor) =>
        Math.min(d, Math.abs(tile.x - anchor.x) + Math.abs(tile.y - anchor.y)),
      Infinity,
    );
  const distance = (tile: Tile, p: Point) =>
    Math.abs(tile.x - p.x) + Math.abs(tile.y - p.y);
  const island = available[0] ?? a;
  const scores = {
    random: () => 0,
    corridor: (tile: Tile) => Math.abs(tile.y - a.y) * 3 + near(tile),
    island: (tile: Tile) => distance(tile, island),
    bridge: (tile: Tile) =>
      (distance(tile, a) + distance(tile, b)) * 3 + near(tile),
    zigzag: (tile: Tile) =>
      Math.abs(tile.y - (a.y + (tile.x % 4 <= 1 ? 0 : 1))) * 3 + near(tile),
    border: (tile: Tile) =>
      Math.min(tile.x, tile.y, grid.cols - 1 - tile.x, grid.rows - 1 - tile.y) *
        3 +
      near(tile),
    crossroad: (tile: Tile) =>
      Math.min(Math.abs(tile.x - a.x), Math.abs(tile.y - a.y)) * 3 + near(tile),
    scattered: (tile: Tile) => -near(tile),
  };
  const score =
    scores[
      patterns[
        (round + Math.floor(random() * patterns.length)) % patterns.length
      ]
    ];
  available.sort((a, b) => score(a) - score(b));
  const occupied = new Set(anchors.map((tile) => tile.id));
  const selected: Tile[] = [];
  const neighbors = (tile: Tile) =>
    directions.flatMap(([dx, dy]) => {
      const next = tileAt(grid, tile.x + 0.5 + dx, tile.y + 0.5 + dy);
      return next ? [next] : [];
    });
  while (selected.length < count && available.length) {
    const groups = new Map<number, number>();
    for (const id of occupied) {
      if (groups.has(id)) continue;
      const queue = [grid.tiles[id]];
      groups.set(id, id);
      for (const current of queue)
        for (const next of neighbors(current)) {
          if (occupied.has(next.id) && !groups.has(next.id)) {
            groups.set(next.id, id);
            queue.push(next);
          }
        }
    }
    const groupCount = new Set(groups.values()).size;
    let bridge: Tile[] | undefined;
    if (groupCount > 1) {
      for (const start of occupied) {
        const queue: { tile: Tile; path: Tile[] }[] = [
          { tile: grid.tiles[start], path: [] },
        ];
        const seen = new Set([start]);
        for (const { tile, path } of queue) {
          if (
            path.length > count - selected.length ||
            (bridge && path.length >= bridge.length)
          )
            break;
          for (const next of neighbors(tile)) {
            if (seen.has(next.id)) continue;
            seen.add(next.id);
            if (occupied.has(next.id)) {
              if (groups.get(next.id) !== groups.get(start)) bridge = path;
            } else queue.push({ tile: next, path: [...path, next] });
          }
        }
        if (bridge?.length === 1) break;
      }
    }
    const next = bridge?.length
      ? bridge
      : [
          available.find((tile) =>
            neighbors(tile).some((neighbor) => occupied.has(neighbor.id)),
          ) ?? available[0],
        ];
    for (const tile of next) {
      occupied.add(tile.id);
      selected.push(tile);
      available.splice(available.indexOf(tile), 1);
    }
  }
  return selected;
}
