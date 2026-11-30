import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "tank",
  theme = "Bến xe sơn";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(5, 0xeed3a5, 0.4).strokeRect(760, 370, 400, 340);
  return "Ngắm theo hướng đầu xe";
}
