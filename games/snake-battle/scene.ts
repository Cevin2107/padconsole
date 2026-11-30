import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";
import { colors } from "../../packages/shared/model";
export const id = "snake",
  theme = "Vườn đuôi sao";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  for (const e of w.entities)
    g.fillStyle(parseInt(colors[e.owner].slice(1), 16), 0.65).fillCircle(
      960 + e.x,
      540 + e.y,
      e.r,
    );
  return "Nhặt sao · tránh đuôi khác màu";
}
