import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";
import { shrinkingWarning } from "./index";

export const id = "sumo",
  theme = "Đảo Cát";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  return shrinkingWarning(w.t)
    ? "Đảo sắp thu nhỏ!"
    : w.players.filter((p) => p.alive).length + " người còn trên đảo";
}
