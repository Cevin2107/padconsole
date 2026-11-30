import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "bomb",
  theme = "Xưởng pháo hoa";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  for (const e of w.entities) {
    g.lineStyle(3, 0xffba59).strokeCircle(960 + e.x, 540 + e.y, e.r);
    if (e.kind === "blast")
      g.fillStyle(0xffc35b, 0.6).fillCircle(960 + e.x, 540 + e.y, e.r);
  }
  return "Tránh vùng báo nổ";
}
