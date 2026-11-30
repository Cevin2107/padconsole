import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "lava",
  theme = "Quần đảo dung nham";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  for (const e of w.entities) {
    g.fillStyle(0x557556).fillCircle(960 + e.x, 540 + e.y, e.r);
    g.lineStyle(6, 0xeddca4).strokeCircle(960 + e.x, 540 + e.y, e.r);
  }
  return (
    "Dung nham dâng sau " + Math.max(0, w.nextItem - w.t).toFixed(1) + " s"
  );
}
