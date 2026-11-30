import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "dodge",
  theme = "Sân bóng thủy triều";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(4, 0xedead3, 0.65)
    .strokeCircle(960, 540, 105)
    .lineBetween(570, 540, 1350, 540);
  return "Nhặt bóng để ném";
}
