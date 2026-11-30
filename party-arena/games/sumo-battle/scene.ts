import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "sumo",
  theme = "Đảo võ đài";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(3, 0xffefd8, 0.55).strokeCircle(960, 540, 65);
  return w.t >= 17 && w.t < 20
    ? "Đảo sắp thu nhỏ!"
    : w.players.filter((p) => p.alive).length + " người còn trên đảo";
}
