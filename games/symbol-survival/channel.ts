import { polygon, type Project } from "./chamber";

type Knot = readonly [number, number];
type Channel = { rim: readonly Knot[]; hole?: readonly Knot[] };

const radial = (count: number, angle = 0, ratio = 1): Knot[] =>
  Array.from({ length: count }, (_, i) => {
    const phase = angle + (i / count) * 2 * Math.PI;
    const radius = i % 2 ? ratio : 1;
    return [Math.cos(phase) * radius, Math.sin(phase) * radius];
  });

const square = [
  [-0.84, -0.93],
  [0.84, -0.93],
  [0.93, -0.84],
  [0.93, 0.84],
  [0.84, 0.93],
  [-0.84, 0.93],
  [-0.93, 0.84],
  [-0.93, -0.84],
] as const satisfies readonly Knot[];
const cross = [
  [-0.99, -0.72],
  [-0.72, -0.99],
  [0, -0.27],
  [0.72, -0.99],
  [0.99, -0.72],
  [0.27, 0],
  [0.99, 0.72],
  [0.72, 0.99],
  [0, 0.27],
  [-0.72, 0.99],
  [-0.99, 0.72],
  [-0.27, 0],
] as const satisfies readonly Knot[];
const circle = radial(32);
const triangle = radial(3, -Math.PI / 2);
const diamond = radial(4, -Math.PI / 2);
const star = radial(10, -Math.PI / 2, 0.53);

const channels: readonly Channel[] = [
  { rim: cross },
  { rim: circle, hole: circle },
  { rim: square, hole: square },
  { rim: triangle, hole: triangle },
  { rim: diamond, hole: diamond },
  { rim: star },
];

export function paintChannel(
  ctx: CanvasRenderingContext2D,
  project: Project,
  symbol: number,
  color: string,
  x: number,
  y: number,
  z: number,
  scale: number,
) {
  const { rim, hole } = channels[symbol];
  const transform = (knots: readonly Knot[], radius: number, height: number) =>
    knots.map(([dx, dy]) =>
      project(
        x + dx * radius * scale,
        y + dy * radius * scale,
        z + height * scale,
      ),
    );
  function band(
    radius: number,
    bore: number,
    height: number,
    fill: string | CanvasGradient,
  ) {
    const path = new Path2D();
    for (const loop of [
      transform(rim, radius, height),
      hole && transform(hole, bore, height),
    ]) {
      if (!loop) continue;
      path.moveTo(loop[0].x, loop[0].y);
      for (const point of loop.slice(1)) path.lineTo(point.x, point.y);
      path.closePath();
    }
    ctx.fillStyle = fill;
    ctx.fill(path, "evenodd");
  }

  const near = project(x, y + 0.26 * scale, z);
  const far = project(x, y - 0.26 * scale, z);
  const steel = ctx.createLinearGradient(0, far.y, 0, near.y + 0.01);
  steel.addColorStop(0, "#131d22");
  steel.addColorStop(0.47, "#34434b");
  steel.addColorStop(1, "#758488");
  band(0.282, 0.126, 0.005, steel);
  band(0.258, 0.146, 0.007, "#080e12");

  const lens = ctx.createLinearGradient(0, far.y, 0, near.y + 0.01);
  lens.addColorStop(0, color + "c4");
  lens.addColorStop(0.44, color);
  lens.addColorStop(1, color + "87");
  ctx.save();
  ctx.shadowColor = color + "80";
  ctx.shadowBlur = 4;
  band(0.227, 0.161, -0.01, lens);
  ctx.restore();

  // Short cover at the edge of the tile reads as part of its mounting rail.
  const rail = (a: number, b: number, depth: number) => [
    project(x + a * scale, y + 0.325 * scale, z + depth * scale),
    project(x + b * scale, y + 0.325 * scale, z + depth * scale),
    project(x + b * scale, y + 0.357 * scale, z + depth * scale),
    project(x + a * scale, y + 0.357 * scale, z + depth * scale),
  ];
  polygon(ctx, rail(-0.19, 0.19, 0.007), "#0e171d", "#52616a");
  polygon(ctx, rail(-0.13, 0.13, 0.009), color + "8a");
}
