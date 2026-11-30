import { rules } from "./config";
export function templeProjection(cols: number, rows: number) {
  const width = Math.min(1520, 112 * cols),
    height = 642;
  return (x: number, y: number) => {
    const depth = y / (rows * rules.tileSize);
    const scale = 0.63 + 0.37 * depth;
    return {
      x: 960 + (x / (cols * rules.tileSize) - 0.5) * width * scale,
      y: 292 + height * depth,
      scale,
    };
  };
}
export type TempleProjection = ReturnType<typeof templeProjection>;
