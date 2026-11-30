import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "zombie",
  theme = "Rừng bào tử";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(7, 0x805e91, 0.6).strokeCircle(960, 540, w.r - 26);
  return (
    "Nấm đang đuổi · " + w.entities.filter((e) => e.kind === "enemy").length
  );
}
