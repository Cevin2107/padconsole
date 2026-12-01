import type { GiftMap } from "./maps";

function smooth(x: number) {
  const ratio = Math.max(0, Math.min(1, (x - 55) / 68));
  return ratio * ratio * (3 - 2 * ratio);
}
// Build the visible relief around the same field coordinates used by the server.
export function terrainHeight(field: { width: number; height: number; map: GiftMap }, x: number, z: number) {
  const edge = Math.max(0, Math.abs(x) / field.width - .51);
  const hill = (x0: number, z0: number, rx: number, rz: number) =>
    Math.exp(-(((x - x0) / rx) ** 2 + ((z - z0) / rz) ** 2));
  const h = 11 * Math.sin(x / 112 + z / 129) + 8 * Math.cos(z / 71 - x / 144)
    + 85 * edge * edge
    + 56 * hill(-field.width * .63, -field.height * .22, 153, 112)
    + 69 * hill(field.width * .68, field.height * .2, 137, 118)
    - 28 * hill(field.width * .43, -field.height * .3, 135, 115);
  if (field.map !== "christmas") return h;
  const bank = smooth(Math.abs(x));
  return h * bank - 31 * (1 - bank);
}


