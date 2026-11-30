import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";

export const id = "crown",
  theme = "Vườn hoàng gia";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  g.lineStyle(5, 0xffe7a1, 0.45).strokeCircle(960, 540, 160);
  return w.holder < 0
    ? "Vương miện ở giữa đảo"
    : "Giữ vương miện · " +
        (w.players.find((p) => p.id === w.holder)?.name ?? "");
}
