import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "football",
  theme = "Sân bóng cỏ";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(5, 0xffffff, 0.8)
    .lineBetween(960, 150, 960, 930)
    .strokeCircle(960, 540, 70)
    .strokeRect(570, 446, 35, 188)
    .strokeRect(1315, 446, 35, 188);
  return (
    "Đội lẻ " + w.players[0].score + "  –  " + w.players[1].score + " Đội chẵn"
  );
}
