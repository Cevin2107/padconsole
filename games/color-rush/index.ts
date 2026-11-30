import {
  type Module,
  type World,
  type Body,
  type Input,
} from "../../packages/shared/model";
import { rules, dimensions } from "./config";
import { entries, capture, tileAt, type Candidate } from "./grid";

const pending = new WeakMap<World, Candidate[]>();
export function ranks(w: World) {
  return Object.fromEntries(
    w.players.map((p) => [
      p.id,
      1 + w.players.filter((other) => other.score > p.score).length,
    ]),
  );
}
function approach(p: Body, x: number, y: number, amount: number) {
  const dx = x - p.vx,
    dy = y - p.vy;
  const scale = Math.min(1, amount / (Math.hypot(dx, dy) || 1));
  p.vx += dx * scale;
  p.vy += dy * scale;
}
function move(p: Body, input: Input, w: World, dt: number) {
  if (!p.online) {
    p.vx = p.vy = p.dash = 0;
    return;
  }
  const grid = w.territory!,
    stats = grid.stats[p.id];
  dt = Math.min(dt, Math.max(0, w.limit - (w.t - dt)));
  p.cool = Math.max(0, p.cool - dt);
  const length = Math.hypot(input.x, input.y);
  const magnitude =
    length <= rules.deadZone
      ? 0
      : (Math.min(1, length) - rules.deadZone) / (1 - rules.deadZone);
  const x = magnitude ? input.x / length : 0,
    y = magnitude ? input.y / length : 0;
  if (!p.dash && magnitude) {
    p.fx = x;
    p.fy = y;
  }
  if (input.action && !p.cool) {
    p.dash = rules.dashDuration;
    p.cool = rules.dashCooldown;
    stats.dashes++;
  }
  const from = { x: p.x, y: p.y };
  const dashStep = Math.min(dt, p.dash);
  if (dashStep) {
    p.vx = rules.dashSpeed * p.fx;
    p.vy = rules.dashSpeed * p.fy;
    p.dash = Math.max(0, p.dash - dashStep);
    if (p.dash < 1e-8) p.dash = 0;
  } else
    approach(
      p,
      rules.speed * x * magnitude,
      rules.speed * y * magnitude,
      (magnitude ? rules.acceleration : rules.deceleration) * dt,
    );
  const clamp = (v: number, span: number) =>
    Math.max(rules.radius, Math.min(span * rules.tileSize - rules.radius, v));
  p.x = clamp(p.x + p.vx * (dashStep || dt), grid.cols);
  p.y = clamp(p.y + p.vy * (dashStep || dt), grid.rows);
  stats.distance += Math.hypot(p.x - from.x, p.y - from.y);
  for (const item of entries(grid, from, p))
    pending.get(w)!.push({ ...item, id: p.id });
}
export function useSpawn(w: World, round: number) {
  const { cols, rows } = w.territory!;
  const perimeter = 2 * (cols - 2 + (rows - 2));
  for (const [i, p] of w.players.entries()) {
    let offset =
      (Math.floor((i * perimeter) / w.players.length) + (round - 1) * 3) %
      perimeter;
    let col: number, row: number;
    if (offset < cols - 2) {
      col = offset + 1;
      row = 1;
    } else if ((offset -= cols - 2) < rows - 2) {
      col = cols - 2;
      row = offset + 1;
    } else if ((offset -= rows - 2) < cols - 2) {
      col = cols - 2 - offset;
      row = rows - 2;
    } else {
      offset -= cols - 2;
      col = 1;
      row = rows - 2 - offset;
    }
    p.x = (col + 0.5) * rules.tileSize;
    p.y = (row + 0.5) * rules.tileSize;
    const length = Math.hypot(cols * 32 - p.x, rows * 32 - p.y);
    p.fx = (cols * 32 - p.x) / length;
    p.fy = (rows * 32 - p.y) / length;
  }
}
export const color: Module = {
  id: "color",
  title: "Color Rush",
  description:
    "Chạy để tô màu, cướp ô đối thủ và giữ nhiều lãnh thổ nhất khi hết giờ.",
  action: "DASH",
  icon: "1f3a8",
  min: rules.minPlayers,
  max: rules.maxPlayers,
  seconds: rules.defaultDuration,
  playerCollision: false,
  init(w) {
    const [cols, rows] = dimensions(w.players.length);
    w.territory = {
      cols,
      rows,
      revision: 0,
      tiles: Array.from({ length: cols * rows }, (_, id) => ({
        id,
        row: Math.floor(id / cols),
        col: id % cols,
        owner: -1,
        previousOwner: -1,
        capturedAt: 0,
        type: "normal",
        lockUntil: 0,
        revision: 0,
      })),
      stats: Object.fromEntries(
        w.players.map((p) => [
          p.id,
          {
            owned: 0,
            captured: 0,
            stolen: 0,
            lost: 0,
            peak: 0,
            dashes: 0,
            distance: 0,
            dnf: false,
            lateRank: 0,
          },
        ]),
      ),
    };
    useSpawn(w, 1);
    pending.set(w, []);
  },
  move,
  update(w, dt) {
    const grid = w.territory!;
    if (w.t <= dt + 1e-9)
      capture(
        grid,
        w.players
          .filter((p) => p.online && p.alive)
          .map((p) => ({ id: p.id, tile: tileAt(grid, p), t: 0 })),
        w.t,
      );
    capture(grid, pending.get(w)!, w.t);
    pending.set(w, []);
    for (const p of w.players)
      p.score = grid.stats[p.id].owned * rules.tilePoints;
    if (
      w.t >= w.limit - 10 &&
      w.players.some((p) => grid.stats[p.id].lateRank === 0)
    ) {
      const current = ranks(w);
      for (const p of w.players) grid.stats[p.id].lateRank = current[p.id];
    }
    if (w.t + 1e-9 >= w.limit) {
      w.t = w.limit;
      w.done = true;
    }
  },
  rank: (p) => p.score,
};
