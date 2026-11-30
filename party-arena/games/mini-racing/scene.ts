import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "racing",
  theme = "Đường đua san hô";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(145, 0x516068).strokeCircle(960, 540, 289);
  g.lineStyle(4, 0xf6e2b4)
    .strokeCircle(960, 540, 364)
    .strokeCircle(960, 540, 215);
  for (const e of w.entities)
    g.lineStyle(5, 0xffe0a3, 0.7).strokeCircle(960 + e.x, 540 + e.y, e.r);
  return "Cổng đã qua · " + Math.max(...w.players.map((p) => p.score)) + "/12";
}
