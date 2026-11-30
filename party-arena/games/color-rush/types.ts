export interface Tile {
  id: number;
  row: number;
  col: number;
  owner: number;
  previousOwner: number;
  capturedAt: number;
  type: "normal" | "blocked";
  lockUntil: number;
  revision: number;
}
export interface TerritoryStats {
  owned: number;
  captured: number;
  stolen: number;
  lost: number;
  peak: number;
  dashes: number;
  distance: number;
  dnf: boolean;
  lateRank: number;
}
export interface Territory {
  cols: number;
  rows: number;
  revision: number;
  tiles: Tile[];
  stats: Record<number, TerritoryStats>;
}
export interface TileUpdate {
  roundKey: number;
  revision: number;
  from: number;
  full: boolean;
  tiles: Tile[];
}
export interface TerritoryResult {
  board: Territory;
  scores: Record<number, number>;
  comeback: number[];
  aborted: boolean;
}
