import { rules } from "./config";
import type { Territory } from "./types";
export type Point = { x: number; y: number };
const epsilon = 1e-9;
export function tileAt(grid: Territory, p: Point) {
  const col = Math.floor(p.x / rules.tileSize),
    row = Math.floor(p.y / rules.tileSize);
  return col >= 0 && row >= 0 && col < grid.cols && row < grid.rows
    ? row * grid.cols + col
    : -1;
}
export function entries(grid: Territory, from: Point, to: Point) {
  const start = tileAt(grid, from);
  if (start < 0 || (from.x === to.x && from.y === to.y)) return [];
  let col = start % grid.cols,
    row = Math.floor(start / grid.cols);
  const dx = to.x - from.x,
    dy = to.y - from.y;
  const sx = Math.sign(dx),
    sy = Math.sign(dy),
    size = rules.tileSize;
  const strideX = sx ? size / Math.abs(dx) : Infinity;
  const strideY = sy ? size / Math.abs(dy) : Infinity;
  let nextX = sx ? ((col + Number(sx > 0)) * size - from.x) / dx : Infinity;
  let nextY = sy ? ((row + Number(sy > 0)) * size - from.y) / dy : Infinity;
  const crossed: { tile: number; t: number }[] = [];
  while (Math.min(nextX, nextY) <= 1 + epsilon) {
    const t = Math.min(nextX, nextY);
    if (Math.abs(nextX - t) < epsilon) {
      col += sx;
      nextX += strideX;
    }
    if (Math.abs(nextY - t) < epsilon) {
      row += sy;
      nextY += strideY;
    }
    if (col < 0 || col >= grid.cols || row < 0 || row >= grid.rows) break;
    const tile = row * grid.cols + col;
    // At the endpoint, use half-open ownership and ignore zero-area corner touches.
    if (t < 1 - epsilon || tile === tileAt(grid, to))
      crossed.push({ tile, t: Math.max(0, t) });
  }
  return crossed;
}
export interface Candidate {
  tile: number;
  t: number;
  id: number;
}
export function capture(grid: Territory, candidates: Candidate[], now: number) {
  const latest = new Map<number, Candidate & { tied: boolean }>();
  for (const item of candidates) {
    const other = latest.get(item.tile);
    if (!other || item.t > other.t + epsilon)
      latest.set(item.tile, { ...item, tied: false });
    else if (Math.abs(item.t - other.t) <= epsilon && other.id !== item.id)
      other.tied = true;
  }
  for (const item of latest.values()) {
    const tile = grid.tiles[item.tile],
      claimant = grid.stats[item.id];
    if (
      !tile ||
      !claimant ||
      item.tied ||
      tile.owner === item.id ||
      tile.type === "blocked" ||
      tile.lockUntil > now
    )
      continue;
    const previous = grid.stats[tile.owner];
    if (previous) {
      previous.owned--;
      previous.lost++;
      claimant.stolen++;
    }
    claimant.owned++;
    claimant.captured++;
    claimant.peak = Math.max(claimant.peak, claimant.owned);
    tile.previousOwner = tile.owner;
    tile.owner = item.id;
    tile.capturedAt = now;
    tile.revision = ++grid.revision;
  }
}
