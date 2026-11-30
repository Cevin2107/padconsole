import type Phaser from "phaser";
import type { World } from "../../packages/shared/model";
import { shrinkingWarning } from "./index";
import { eruption } from "./config";

export const id = "sumo",
  theme = "Đảo Cát";
export function draw(g: Phaser.GameObjects.Graphics, w: World) {
  if (w.map === "Miệng núi lửa") {
    const { x, y, at } = w.hazard;
    const elapsed = w.t - at;
    if (elapsed >= -eruption.warning && elapsed < eruption.active) {
      const cx = 960 + x,
        cy = 540 + y;
      const active = elapsed >= 0;
      g.fillStyle(0xe95e31, active ? 0.54 : 0.22).fillCircle(
        cx,
        cy,
        eruption.radius,
      );
      g.lineStyle(6, active ? 0xffe5ac : 0xffbe67, 0.94).strokeCircle(
        cx,
        cy,
        eruption.radius,
      );
      const progress = active
        ? 1 - elapsed / eruption.active
        : 1 + elapsed / eruption.warning;
      g.fillStyle(0xffae57, 0.36).fillCircle(
        cx,
        cy,
        eruption.radius * progress,
      );
      g.fillStyle(0xffdc8a, 0.93).fillCircle(
        cx,
        cy,
        active ? 36 * progress : 9,
      );
      if (active) {
        for (let i = 0; i < 12; i++) {
          const angle = i * 2.4;
          const distance = 20 + (1 - progress) * (50 + (i % 4) * 15);
          g.fillStyle(i % 2 ? 0xffd18a : 0xff8a42, progress).fillCircle(
            cx + Math.cos(angle) * distance,
            cy + Math.sin(angle) * distance,
            4 + (i % 3) * 2,
          );
        }
      }
      return active ? "Dung nham phun!" : "Sắp phun · Rời vòng sáng!";
    }
  }
  return shrinkingWarning(w.t)
    ? "Đảo sắp thu nhỏ!"
    : w.players.filter((p) => p.alive).length + " người còn trên đảo";
}
