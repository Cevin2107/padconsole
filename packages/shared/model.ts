import type { BirdView } from "../../games/bird-count";
import type { Territory, TerritoryResult } from "../../games/color-rush/types";
import type { CardSettings, PublicCards } from "../cards/protocol";
import type { ParkState } from "../../games/animal-park";
import type { ParkWorldId } from "../../games/animal-park/levels";
import type { CrownState, captureResults } from "../../games/crown-capture";
import type { ForkliftState } from "../../games/forklift-frenzy";
import type { SymbolResult, SymbolState } from "../../games/symbol-survival";
import type { SymbolSettings } from "../../games/symbol-survival/config";
import type { GiftState, GiftResult } from "../../games/gift-thief";
import type { TagState } from "../../games/bomb-tag";
import type { Car, KartState } from "../../games/animal-kart";
import type { FootballSetup, FootballState } from "../../games/animal-football";
import type { KitchenState, KitchenResult } from "../../games/animal-kitchen";
import type { KitchenMode } from "../../games/animal-kitchen/config";
import type { ZombieState } from "../../games/zombie-survival";
export const roomCapacity = 12;
export const animals = [
  "1f43b",
  "1f42f",
  "1f43c",
  "1f431",
  "1f438",
  "1f43a",
  "1f42e",
  "1f437",
  "1f430",
  "1f428",
];
export const colors = [
  "#ffc04d",
  "#ff836b",
  "#8dddff",
  "#c7aeff",
  "#afde66",
  "#f5a5ce",
  "#6ce6cd",
  "#d6ae87",
  "#f4f19b",
  "#9daeff",
  "#f58edd",
  "#a1e5ff",
];
export const maps = ["Đảo nổi", "Sông băng", "Miệng núi lửa"] as const;
export type MapName = (typeof maps)[number];
export type GameId =
  | "bird-count"
  | "sumo"
  | "bomb-tag"
  | "crown-capture"
  | "animal-park"
  | "forklift-frenzy"
  | "symbol-survival"
  | "gift-thief"
  | "animal-kitchen"
  | "animal-kart"
  | "animal-football"
  | "crown"
  | "treasure"
  | "bomb"
  | "lava"
  | "tank"
  | "football"
  | "racing"
  | "snake"
  | "color"
  | "zombie"
  | "dodge";
export const supportsBots = (game: GameId) =>
  game === "bird-count" ||
  game === "animal-park" ||
  game === "symbol-survival" || game === "crown-capture" || game === "gift-thief" ||
  game === "forklift-frenzy" || game === "animal-kitchen" || game === "zombie" ||
  game === "color" || game === "sumo" || game === "bomb-tag" || game === "animal-kart" || game === "animal-football";
export interface Seat {
  ping?: number;
  avatar?: number;
  bot?: boolean;
  id: number;
  name: string;
  ready: boolean;
  online: boolean;
}
export interface Input {
  forkUp?: boolean;
  forkDown?: boolean;
  forkFling?: boolean;
  forkBoost?: boolean;
  forkReset?: boolean;
  giftItem?: boolean;
  kitchenWork?: boolean;
  kitchenDash?: boolean;
  kitchenThrow?: boolean;
  quickShot?: boolean;
  cancelShot?: boolean;
  shoot?: boolean;
  footballSkill?: boolean;
  sprint?: boolean;
  gas?: boolean;
  brake?: boolean;
  drift?: boolean;
  x: number;
  y: number;
  action: boolean;
  sample?: number;
  seq?: number;
}
export interface Body extends Seat {
  sample?: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  fx: number;
  fy: number;
  alive: boolean;
  outAt: number;
  ko: number;
  lastHit: number;
  hitter: number;
  dash: number;
  cool: number;
  shield: boolean;
  heavy: number;
  boost: number;
  score: number;
  hit: number;
}
export interface Item {
  x: number;
  y: number;
  kind: "shield" | "speed" | "heavy" | "gem" | "crown";
}
export interface Entity {
  x: number;
  y: number;
  vx: number;
  vy: number;
  owner: number;
  life: number;
  kind: string;
  r: number;
}
export interface World {
  park?: ParkState;
  capture?: CrownState;
  forklift?: ForkliftState;
  symbol?: SymbolState;
  gift?: GiftState;
  kitchen?: KitchenState;
  football?: FootballState;
  zombie?: ZombieState;
  kart?: KartState;
  tag?: TagState;
  territory?: Territory;
  roundKey?: number;
  t: number;
  seed: number;
  r: number;
  map: MapName;
  players: Body[];
  items: Item[];
  entities: Entity[];
  nextItem: number;
  hazard: { x: number; y: number; at: number };
  holder: number;
  done: boolean;
  limit: number;
}
export interface Module {
  playerCollision?: false;
  id: GameId;
  title: string;
  description: string;
  action: string;
  icon: string;
  min: number;
  max: number;
  seconds: number;
  team?: boolean;
  pad?: "dpad" | "steer";
  init: (w: World) => void;
  update: (w: World, dt: number) => void;
  move?: (p: Body, input: Input, w: World, dt: number) => void;
  rank: (p: Body, w: World) => number;
}
export type Phase =
  | "LOBBY"
  | "GAME_SELECTION"
  | "TUTORIAL"
  | "MAP_VOTE"
  | "KITCHEN_BRIEF"
  | "FOOTBALL_TEAMS"
  | "FOOTBALL_MODE"
  | "FOOTBALL_LINEUP"
  | "GIFT_INTRO"
  | "COUNTDOWN"
  | "PLAYING"
  | "TIME_UP"
  | "ROUND_RESULT"
  | "FINAL_RESULT";
export const isPartyWaiting = (phase: Phase) =>
  phase === "LOBBY" || phase === "GAME_SELECTION" || phase === "TUTORIAL";
export interface RoomView {
  bird?: BirdView;
  captureMap?: string;
  captureResult?: ReturnType<typeof captureResults>;
  parkStart?: number;
  parkWorld?: ParkWorldId;
  parkBest?: Partial<Record<ParkWorldId, Record<number, number>>>;
  parkResult?: { complete: boolean; cleared: number; tries: number; seconds: number };
  kitchenPractice?: boolean;
  symbolSettings?: SymbolSettings;
  symbolResult?: SymbolResult;
  giftMap?: string;
  forkliftResult?: { id: number; rank: number; score: number; delivered: number }[];
  giftResult?: GiftResult;
  kitchenMap?: string;
  kitchenMode?: KitchenMode;
  kitchenResult?: KitchenResult;
  roundKey?: number;
  football?: FootballSetup;
  footballResult?: Pick<FootballState,"score"|"players"|"elapsed">;
  zombieResult?: { outcome: "victory" | "defeat"; map: number; wave: number; kills: number; awards: { title: string; id: number; value: number }[] };
  kartMap?: string;
  mapVote?: { until: number; options: string[]; votes: Record<number, string>; winner?: string };
  kartResult?: { at: number; cars: Car[] };
  tagResult?: { winner: number; order: number[]; passes: Record<number, number> };
  cardSettings?: CardSettings;
  cards?: PublicCards;
  sumoResult?: Record<number, { knockouts: number; survived: number }>;
  colorSeconds?: number;
  territoryResult?: TerritoryResult;
  code: string;
  phase: Phase;
  paused: boolean;
  count: number;
  round: number;
  rounds: number;
  leg: number;
  queue: GameId[];
  game: GameId;
  map: MapName;
  seats: Seat[];
  points: Record<number, number>;
  match: Record<number, number>;
  roundScore: Record<number, number>;
  url: string;
}
export const neutral = (): Input => ({ x: 0, y: 0, action: false });
export function award(values: number[]) {
  const sorted = [...values].sort((a, b) => b - a);
  return values.map((v) => {
    const rank = (sorted.indexOf(v) + sorted.lastIndexOf(v)) / 2;
    return values.length === 1 ? 100 : 100 - (90 * rank) / (values.length - 1);
  });
}
export function random(w: World) {
  w.seed = (Math.imul(1664525, w.seed) + 1013904223) >>> 0;
  return w.seed / 4294967296;
}
export function scatter(w: World, r = w.r * 0.78) {
  const a = random(w) * 2 * Math.PI,
    d = Math.sqrt(random(w)) * r;
  return { x: Math.cos(a) * d, y: Math.sin(a) * d };
}
export const dist = (
  a: { x: number; y: number },
  b: { x: number; y: number },
) => Math.hypot(a.x - b.x, a.y - b.y);
