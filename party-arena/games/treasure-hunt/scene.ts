import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "treasure",
  theme = "Vịnh thủy tinh";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(6, 0xe6d393, 0.45).strokeCircle(960, 540, 110);
  return "Ngọc đã nhặt · " + w.players.reduce((s, p) => s + p.score, 0);
}
