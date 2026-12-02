import { parkBot } from "../../games/animal-park/bot";
import type { Body, GameId, Input, World } from "../../packages/shared/model";
import { neutral, supportsBots } from "../../packages/shared/model";
import { captureBot } from "../../games/crown-capture";
import { symbolBot } from "../../games/symbol-survival";
import { giftBot } from "../../games/gift-thief";
import { tagRules } from "../../games/bomb-tag";
import { kitchenBot } from "../../games/animal-kitchen";
import { forkliftBot } from "../../games/forklift-frenzy";
import { zombieBot } from "../../games/zombie-survival";
import { kartBot } from "../../games/animal-kart";
import { footballBot } from "../../games/animal-football";
import { rules as paint } from "../../games/color-rush/config";

export interface Brain {
  seed: number;
  aggression: number;
  turn: number;
  thinkAt: number;
  aim: Input;
  target?: { x: number; y: number };
}

function random(brain: Brain) {
  brain.seed = (Math.imul(brain.seed, 1664525) + 1013904223) >>> 0;
  return brain.seed / 4294967296;
}

export function createBrain(seed: number): Brain {
  const brain = { seed, aggression: 0, turn: 0, thinkAt: 0, aim: neutral() };
  brain.aggression = 0.35 + random(brain) * 0.65;
  brain.turn = random(brain) < 0.5 ? -1 : 1;
  return brain;
}

function aim(p: Body, x: number, y: number, action = false): Input {
  const dx = x - p.x,
    dy = y - p.y,
    length = Math.max(1, Math.hypot(dx, dy));
  return { x: dx / length, y: dy / length, action };
}

function wrestle(w: World, p: Body, brain: Brain): Input {
  const radius = Math.hypot(p.x, p.y);
  const projected = Math.hypot(p.x + p.vx * 0.29, p.y + p.vy * 0.29);
  if (Math.max(radius, projected) > w.r - 55) {
    return aim(p, 0, 0, radius > w.r - 24 && p.cool <= 0);
  }
  const rival = w.players
    .filter((q) => q.alive && q.id !== p.id)
    .reduce<
      Body | undefined
    >((best, q) => (!best || Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best), undefined);
  if (!rival) return neutral();
  const distance = Math.hypot(rival.x - p.x, rival.y - p.y);
  const direct = aim(p, rival.x + rival.vx * 0.1, rival.y + rival.vy * 0.1);
  const outward = direct.x * rival.x + direct.y * rival.y;
  if (
    p.cool <= 0 &&
    distance < 145 &&
    outward > -20 &&
    Math.hypot(p.x + 170 * direct.x, p.y + 170 * direct.y) < w.r - 25 &&
    random(brain) < brain.aggression
  )
    return { ...direct, action: true };
  const flank = distance > 80 ? brain.turn * (1 - brain.aggression) * 0.48 : 0;
  return aim(
    p,
    rival.x - direct.y * distance * flank,
    rival.y + direct.x * distance * flank,
  );
}

function paintTiles(w: World, p: Body, brain: Brain) {
  const board = w.territory!;
  if (
    !brain.target ||
    Math.hypot(brain.target.x - p.x, brain.target.y - p.y) < 26 ||
    random(brain) < 0.12
  ) {
    let value = -Infinity;
    for (const tile of board.tiles) {
      if (
        tile.owner === p.id ||
        tile.type === "blocked" ||
        tile.lockUntil > w.t
      )
        continue;
      const x = (tile.col + 0.5) * paint.tileSize,
        y = (tile.row + 0.5) * paint.tileSize;
      const distance = Math.hypot(p.x - x, p.y - y);
      const reward = tile.owner < 0 ? 1 : 0.65 + brain.aggression;
      const priority =
        reward - distance / (paint.tileSize * 9) + random(brain) * 0.52;
      if (priority > value) {
        value = priority;
        brain.target = { x, y };
      }
    }
  }
  const target = brain.target;
  if (!target) return neutral();
  const distance = Math.hypot(target.x - p.x, target.y - p.y);
  const direction = aim(p, target.x, target.y);
  const x = p.x + direction.x * 225,
    y = p.y + direction.y * 225;
  const safe =
    x > 23 &&
    y > 23 &&
    x < board.cols * paint.tileSize - 23 &&
    y < board.rows * paint.tileSize - 23;
  return {
    ...direction,
    action:
      p.cool <= 0 && safe && distance > 110 && random(brain) < brain.aggression,
  };
}

export function botInput(game: GameId, w: World, p: Body, brain: Brain): Input {
  if (w.park) return parkBot(w, p);
  if (w.capture) return captureBot(w, p);
  if (w.symbol) return symbolBot(w, p);
  if (w.gift) return giftBot(w, p, p.id % 7);
  if (!p.alive || !supportsBots(game)) return neutral();
  if (game === "animal-kitchen") return kitchenBot(w, p);
  if (game === "forklift-frenzy") return forkliftBot(w, p);
  if (game === "zombie") return zombieBot(w, p);
  if (game === "animal-kart") return kartBot(w, p);
  if (game === "animal-football") return footballBot(w, p);
  if (w.t < brain.thinkAt) return { ...brain.aim, action: false };
  const input =
    game === "sumo" ? wrestle(w, p, brain) : game === "bomb-tag" ? tag(w, p, brain) : paintTiles(w, p, brain);
  brain.thinkAt = w.t + 0.1 + random(brain) * 0.14;
  brain.aim = input;
  return input;
}

function tag(w: World, p: Body, brain: Brain): Input {
  const state = w.tag!;
  const holder = w.players.find((other) => other.id === w.holder);
  const chasing = p.id === w.holder;
  const xLimit = tagRules.x * state.scale - 68;
  const yLimit = tagRules.y * state.scale - 68;
  const target = chasing ? w.players.filter((other) => other.alive && other.online && other !== p &&
    w.t >= (state.immune[other.id] ?? 0))
    .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0] : holder;
  if (!target) return aim(p, p.x * 0.55, p.y * 0.55);
  const d = Math.hypot(p.x - target.x, p.y - target.y) || 1;
  const options = Array.from({ length: 12 }, (_, i) => {
    const angle = i * Math.PI / 6;
    const x = Math.max(-xLimit, Math.min(xLimit, p.x + Math.cos(angle) * 185));
    const y = Math.max(-yLimit, Math.min(yLimit, p.y + Math.sin(angle) * 185));
    const distance = Math.hypot(x - target.x - target.vx * 0.17, y - target.y - target.vy * 0.17);
    return { x, y, score: (chasing ? -distance : distance) + random(brain) * 24 };
  }).sort((a, b) => b.score - a.score);
  const next = options[0];
  return { ...aim(p, next.x, next.y), action: p.cool <= 0 && d < (chasing ? 255 : 155) && random(brain) < brain.aggression };
}
