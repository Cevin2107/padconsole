import {
  neutral,
  random,
  type Body,
  type Input,
  type Module,
  type World,
} from "../../packages/shared/model";
import {
  collapsePlan,
  finalRound,
  defaultSettings,
  difficulties,
  startingGrid,
  viewY,
  type SymbolSettings,
} from "./config";
import {
  center,
  landing,
  restoration,
  routes,
  shuffled,
  supported,
  tileAt,
  type Grid,
} from "./grid";
import { applyMovement, resolvePlayers, type Fighter } from "./physics";

export type SymbolState = Grid & {
  settings: SymbolSettings;
  round: number;
  phase: "standby" | "move" | "warning" | "collapse" | "restoring" | "showdown";
  at: number;
  until: number;
  duration: number;
  target: number;
  fighters: Record<number, Fighter>;
};

export function setupSymbol(w: World, settings = defaultSettings) {
  const n = w.players.length;
  const { cols, rows } = startingGrid;
  const s: SymbolState = {
    cols,
    rows,
    scale: 1,
    settings,
    round: 0,
    phase: "standby",
    at: 0,
    until: 0.65,
    duration: 1,
    target: -1,
    fighters: {},
    tiles: Array.from({ length: cols * rows }, (_, id) => ({
      id,
      x: id % cols,
      y: Math.floor(id / cols),
      state: "active",
      symbol: id % 3,
      at: 0,
    })),
  };
  w.symbol = s;
  const spawns = Array.from({ length: n }, (_, i) => {
    const angle = (2 * Math.PI * i) / n;
    return {
      x: cols / 2 + (cols / 2 - 1) * Math.cos(angle),
      y: rows / 2 + (rows / 2 - 1) * Math.sin(angle),
    };
  });
  const free = [...s.tiles];
  w.players.forEach((p, i) => {
    const spawn = spawns[i];
    free.sort(
      (a, b) =>
        Math.hypot(a.x + 0.5 - spawn.x, a.y + 0.5 - spawn.y) -
        Math.hypot(b.x + 0.5 - spawn.x, b.y + 0.5 - spawn.y),
    );
    Object.assign(p, center(free.shift()!), { fx: 1, fy: 0 });
    s.fighters[p.id] = {
      push: 0,
      stagger: 0,
      guard: 0,
      kx: 0,
      ky: 0,
      dashes: 0,
      rounds: 0,
      close: 0,
      swinging: 0,
      struck: 0,
    };
  });
}

export function reveal(w: World) {
  const s = w.symbol!,
    settings = difficulties[s.settings.difficulty];
  const active = shuffled(s.tiles.filter(supported), () => random(w));
  s.round++;
  s.duration = Math.max(settings.min, settings.start - (s.round - 1) * 0.23);
  const previous = s.target;
  const count = Math.min(active.length, settings.symbols, s.round + 2);
  const choices = Array.from({ length: count }, (_, id) => id).filter(
    (id) => id !== previous,
  );
  s.target = choices[Math.floor(random(w) * choices.length)];
  const reach = w.players
    .filter((p) => p.alive)
    .map((p) => {
      const start = p.dash > 0 ? landing(p) : p;
      return routes(
        s,
        start,
        s.duration - p.dash - 0.18,
        p.cool < 0.07 && !p.dash,
      );
    })
    .filter((route) => route.size);
  const needed = collapsePlan[s.round - 1].safe;
  const safe = new Set<number>();
  if (needed === 2) {
    // Give as many players as possible a route, preferring adjacent tiles for the duel.
    let best = -1;
    for (const [i, a] of active.entries()) {
      for (const b of active.slice(i + 1)) {
        const joined = Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
        const score =
          reach.filter((r) => r.has(a.id) || r.has(b.id)).length * 2 +
          Number(joined);
        if (score <= best) continue;
        best = score;
        safe.clear();
        safe.add(a.id);
        safe.add(b.id);
      }
    }
  } else {
    const uncovered = [...reach];
    while (uncovered.length && safe.size < needed) {
      const coverage = (id: number) =>
        uncovered.filter((route) => route.has(id)).length;
      const tile = active.reduce((best, candidate) =>
        coverage(candidate.id) > coverage(best.id) ? candidate : best,
      );
      safe.add(tile.id);
      for (let i = uncovered.length - 1; i >= 0; i--)
        if (uncovered[i].has(tile.id)) uncovered.splice(i, 1);
    }
    while (safe.size < needed) {
      const adjacent = (tile: Grid["tiles"][number]) =>
        active.some(
          (other) =>
            safe.has(other.id) &&
            Math.abs(other.x - tile.x) + Math.abs(other.y - tile.y) === 1,
        );
      const tile =
        active.find((tile) => !safe.has(tile.id) && adjacent(tile)) ??
        active.find((tile) => !safe.has(tile.id));
      if (!tile) break;
      safe.add(tile.id);
    }
  }
  const other = shuffled(
    Array.from({ length: count }, (_, id) => id).filter(
      (id) => id !== s.target,
    ),
    () => random(w),
  );
  let i = 0;
  for (const tile of active)
    tile.symbol = safe.has(tile.id) ? s.target : other[i++ % other.length];
  phase(s, "move", w.t, s.duration);
}

function phase(
  s: SymbolState,
  value: SymbolState["phase"],
  at: number,
  duration: number,
) {
  s.phase = value;
  s.at = at;
  s.until = at + duration;
}

function update(w: World) {
  const s = w.symbol!;
  if (s.phase !== "standby") resolvePlayers(w);
  const live = w.players.filter((p) => p.alive);
  if (live.length < 2) {
    const lastFall = Math.max(-1, ...w.players.map((p) => p.outAt));
    const animatingFloor = s.phase === "collapse" && w.t < s.until;
    if (w.t - lastFall >= 0.82 && !animatingFloor) {
      for (const tile of s.tiles)
        if (tile.state === "falling") tile.state = "missing";
      w.done = true;
    }
    return;
  }
  if (s.phase === "showdown") {
    // For the last three seconds each tile retracts to one fighter footprint.
    // Two centers can remain. The final release still happens at the buzzer.
    const timeLeft = s.until - w.t;
    if (timeLeft > 0) s.scale = 0.28 + 0.72 * Math.min(1, timeLeft / 3);
    if (timeLeft <= 0.9) {
      for (const tile of s.tiles)
        if (tile.state === "active") {
          tile.state = "warning";
          tile.at = w.t;
        }
    }
    if (w.t >= s.until) {
      for (const tile of s.tiles)
        if (supported(tile)) {
          tile.state = "falling";
          tile.at = w.t;
        }
      // An airborne player also falls when the entire deck is released.
      for (const p of live) p.dash = 0;
      resolvePlayers(w, false);
      phase(s, "collapse", w.t, 1.15);
    }
    return;
  }
  if (s.phase === "move" && s.until - w.t <= 0.9) {
    s.phase = "warning";
    for (const tile of s.tiles)
      if (supported(tile) && tile.symbol !== s.target) {
        tile.state = "warning";
        tile.at = w.t;
      }
  }
  if (w.t < s.until) return;
  switch (s.phase) {
    case "standby":
      reveal(w);
      break;
    case "move":
    case "warning":
      for (const tile of s.tiles)
        if (tile.state === "warning") {
          tile.state = "falling";
          tile.at = w.t;
        }
      for (const p of live) {
        const tile = tileAt(s, p.x, p.y);
        if (supported(tile)) {
          const f = s.fighters[p.id];
          f.rounds++;
          if (
            Math.max(
              Math.abs(p.x - tile!.x - 0.5),
              Math.abs(p.y - tile!.y - 0.5),
            ) > 0.4
          )
            f.close++;
        }
      }
      resolvePlayers(w, false);
      phase(s, "collapse", w.t, 1.15);
      break;
    case "collapse": {
      for (const tile of s.tiles)
        if (tile.state === "falling") tile.state = "missing";
      if (s.round === finalRound - 1) {
        s.round = finalRound;
        phase(s, "showdown", w.t, 7);
        break;
      }
      const count = collapsePlan[s.round - 1].restore;
      for (const tile of restoration(s, count, s.round, () => random(w))) {
        tile.state = "restoring";
        tile.at = w.t;
      }
      phase(s, "restoring", w.t, 0.8);
      break;
    }
    case "restoring":
      for (const tile of s.tiles)
        if (tile.state === "restoring") tile.state = "active";
      reveal(w);
      break;
  }
}

export const symbolSurvival: Module = {
  id: "symbol-survival",
  title: "Sàn Ký Hiệu",
  description: "Tìm đúng ký hiệu, vượt ô trống và trụ lại đến cuối.",
  icon: "1f3af",
  action: "LƯỚT",
  min: 2,
  max: 12,
  seconds: 45,
  playerCollision: false,
  init: setupSymbol,
  move: applyMovement,
  update,
  rank: (p, w) => (p.alive ? w.limit + 1 : p.outAt),
};

export function symbolHud(w: World, id: number) {
  const s = w.symbol!,
    f = s.fighters[id],
    p = w.players.find((player) => player.id === id)!;
  return {
    alive: p.alive,
    round: s.round,
    players: w.players.filter((player) => player.alive).length,
    rounds: f.rounds,
    dash: p.cool,
    push: Math.max(0, f.push - w.t),
    warning:
      s.phase === "warning" || (s.phase === "showdown" && s.until - w.t <= 0.9),
    struck: f.struck,
    landedPush: p.hit,
    target:
      s.settings.controllerSymbol && ["move", "warning"].includes(s.phase)
        ? s.target
        : undefined,
  };
}
export type SymbolHud = ReturnType<typeof symbolHud>;

export function symbolResults(w: World) {
  return [...w.players]
    .sort((a, b) => symbolSurvival.rank(b, w) - symbolSurvival.rank(a, w))
    .map((p) => {
      const { rounds, dashes, close } = w.symbol!.fighters[p.id];
      return {
        id: p.id,
        place:
          1 +
          w.players.filter(
            (q) => symbolSurvival.rank(q, w) > symbolSurvival.rank(p, w),
          ).length,
        time: p.alive ? w.t : p.outAt,
        rounds,
        dashes,
        close,
        pushes: p.ko,
      };
    });
}
export type SymbolResult = ReturnType<typeof symbolResults>;

export function symbolBot(w: World, p: Body): Input {
  if (!p.alive || p.dash > 0) return neutral();
  const s = w.symbol!,
    feasible = routes(s, p, Math.max(0.1, s.until - w.t), p.cool <= 0);
  const tile = tileAt(s, p.x, p.y);
  const fight =
    s.phase === "showdown" ||
    (s.phase === "collapse" && s.tiles.filter(supported).length === 1);
  const rival = w.players
    .filter((q) => q.alive && q !== p)
    .sort(
      (a, b) =>
        Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y),
    )[0];
  const enemyTile = rival && tileAt(s, rival.x, rival.y);
  const route =
    s.phase === "showdown" && enemyTile
      ? feasible.get(enemyTile.id)
      : [...feasible.values()]
          .filter((r) => r.tile.symbol === s.target)
          .sort((a, b) => a.seconds - b.seconds)[0];
  const canSeek =
    s.phase === "move" ||
    s.phase === "warning" ||
    (s.phase === "showdown" && s.scale === 1);
  const waiting = s.at + 0.32 + (p.id % 7) * 0.095 > w.t;
  const goal = canSeek && route && !waiting ? route.first : tile;
  if (!goal) return neutral();
  const mid = center(goal);
  const near = rival && Math.hypot(rival.x - p.x, rival.y - p.y) < 0.7;
  const swing =
    !!near &&
    s.fighters[p.id].push <= w.t &&
    (fight || (!waiting && (w.t + p.id) % 2.3 < 0.18));
  const aim = swing && rival ? rival : mid;
  const start = tile ? center(tile) : p;
  const centered = Math.hypot(start.x - p.x, start.y - p.y) < 0.075;
  const jump =
    canSeek &&
    !waiting &&
    route?.dash &&
    goal === route.first &&
    centered &&
    !swing;
  const destination =
    canSeek && !waiting && !swing && route?.dash && !centered ? start : aim;
  const dx = jump ? mid.x - start.x : destination.x - p.x;
  const dy = jump ? mid.y - start.y : destination.y - p.y;
  const divisor = Math.max(0.12, Math.hypot(dx, dy));
  return {
    action: false,
    x: dx / divisor,
    y: (dy * viewY) / divisor,
    kitchenDash: jump,
    kitchenThrow: swing,
  };
}
