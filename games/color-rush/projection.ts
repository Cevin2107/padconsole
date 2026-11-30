import { rules } from "./config";
export function templeProjection(cols: number, rows: number) {
  const width = Math.min(1520, 112 * cols),
    height = 649;
  return (x: number, y: number) => {
    const depth = y / (rows * rules.tileSize);
    const scale = 0.68 + 0.32 * depth;
    return {
      x: 960 + (x / (cols * rules.tileSize) - 0.5) * width * scale,
      y: 269 + height * depth,
      scale,
    };
  };
}
export type TempleProjection = ReturnType<typeof templeProjection>;
