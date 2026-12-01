import { maps } from "./config";
import type { Point } from "./grid";

export type Project = (
  x: number,
  y: number,
  z?: number,
) => Point & { perspective: number };
type Vertex = [x: number, y: number, z: number];

export function polygon(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  fill: string | CanvasGradient,
  stroke?: string,
) {
  ctx.beginPath();
  points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

export function paintChamber(
  ctx: CanvasRenderingContext2D,
  map: keyof typeof maps,
  cols: number,
  rows: number,
  project: Project,
) {
  const { sky, light, pit } = maps[map];
  const width = ctx.canvas.width,
    height = ctx.canvas.height;
  const air = ctx.createLinearGradient(0, 0, 0, height);
  air.addColorStop(0, "#101820");
  air.addColorStop(0.48, sky);
  air.addColorStop(1, "#07090c");
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, width, height);

  function face(vertices: Vertex[], top: string, bottom = top, edge?: string) {
    const points = vertices.map((p) => project(...p));
    const first = Math.min(...points.map((p) => p.y));
    const last = Math.max(...points.map((p) => p.y));
    const material = ctx.createLinearGradient(0, first, 0, last + 0.01);
    material.addColorStop(0, top);
    material.addColorStop(1, bottom);
    ctx.lineWidth = 1.2;
    polygon(ctx, points, material, edge);
  }

  function beam(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    warm = false,
  ) {
    const xx = x + w,
      yy = y + d,
      zz = z + h;
    const steel = warm
      ? ["#685844", "#423629", "#211a17"]
      : ["#687986", "#344550", "#141c26"];
    face(
      [
        [x, y, z],
        [x, yy, z],
        [x, yy, zz],
        [x, y, zz],
      ],
      steel[1],
      steel[2],
      "#0e171d",
    );
    face(
      [
        [xx, y, z],
        [xx, yy, z],
        [xx, yy, zz],
        [xx, y, zz],
      ],
      steel[1],
      steel[2],
      "#0e171d",
    );
    face(
      [
        [x, yy, z],
        [xx, yy, z],
        [xx, yy, zz],
        [x, yy, zz],
      ],
      steel[1],
      steel[2],
      "#101a20",
    );
    face(
      [
        [x, y, zz],
        [xx, y, zz],
        [xx, yy, zz],
        [x, yy, zz],
      ],
      steel[0],
      steel[1],
      "#293843",
    );
  }

  function cable(
    vertices: Vertex[],
    weight: number,
    color: string,
    highlight = "#748590",
  ) {
    const points = vertices.map((p) => project(...p));
    ctx.save();
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    for (const [stroke, lineWidth, offset] of [
      ["#071119", weight + 6, 3],
      [color, weight, 0],
      [highlight, weight * 0.19, -weight * 0.25],
    ] as const) {
      ctx.beginPath();
      points.forEach((p, i) =>
        i ? ctx.lineTo(p.x, p.y + offset) : ctx.moveTo(p.x, p.y + offset),
      );
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    }
    ctx.restore();
  }

  function lightAt(
    x: number,
    y: number,
    z: number,
    color: string,
    radius: number,
  ) {
    const p = project(x, y, z);
    const r = radius * p.perspective;
    const glow = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    glow.addColorStop(0, color + "9e");
    glow.addColorStop(0.4, color + "35");
    glow.addColorStop(1, color + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }

  const left = -1.5,
    right = cols + 1.5,
    back = -1.65,
    front = rows + 0.56;
  face(
    [
      [left, back, -3.9],
      [right, back, -3.9],
      [right, front, -3.9],
      [left, front, -3.9],
    ],
    "#263442",
    "#090e15",
  );
  face(
    [
      [left, back, -3.9],
      [right, back, -3.9],
      [right, back, 3.8],
      [left, back, 3.8],
    ],
    "#333c45",
    "#111820",
  );
  for (let x = left; x < right; x += 1) {
    const end = Math.min(right, x + 1);
    face(
      [
        [x + 0.015, back, -1.45],
        [end - 0.015, back, -1.45],
        [end - 0.015, back, 3.6],
        [x + 0.015, back, 3.6],
      ],
      "#252f3b",
      "#18242d",
      "#0e1821",
    );
    face(
      [
        [x + 0.09, back + 0.025, 0.06],
        [end - 0.07, back + 0.025, 0.06],
        [end - 0.07, back + 0.025, 1.55],
        [x + 0.09, back + 0.025, 1.55],
      ],
      "#56616b",
      "#293640",
      "#626974",
    );
    face(
      [
        [x + 0.13, back + 0.034, 0.13],
        [end - 0.11, back + 0.034, 0.13],
        [end - 0.11, back + 0.034, 1.49],
        [x + 0.13, back + 0.034, 1.49],
      ],
      "#333f49",
      "#202b34",
      "#151e28",
    );
  }

  for (const side of [left, right]) {
    const sign = side === left ? 1 : -1,
      edge = side + sign * 0.35;
    face(
      [
        [side, back, -3.9],
        [side, front, -3.9],
        [side, front, 3.8],
        [side, back, 3.8],
      ],
      "#3a4754",
      "#161f27",
      "#435360",
    );
    for (let y = back; y < front; y += 0.85) {
      const end = Math.min(front, y + 0.85);
      face(
        [
          [side + sign * 0.012, y + 0.018, -2.4],
          [side + sign * 0.012, end - 0.018, -2.4],
          [side + sign * 0.012, end - 0.018, 2.6],
          [side + sign * 0.012, y + 0.018, 2.6],
        ],
        "#49535e",
        "#202b35",
        "#161f29",
      );
      beam(Math.min(side, edge), y, -2.45, Math.abs(edge - side), 0.13, 5.1);
      beam(
        Math.min(side, edge),
        y + 0.16,
        -1.95,
        Math.abs(edge - side) + 0.01,
        0.12,
        0.23,
        true,
      );
    }
    for (const z of [-1.65, -0.31, 1.17]) {
      beam(
        Math.min(side, edge),
        back,
        z,
        Math.abs(edge - side),
        front - back,
        0.15,
      );
    }
    const cat = side + sign * 0.48;
    beam(
      Math.min(edge, cat),
      back + 0.24,
      -0.83,
      Math.abs(cat - edge),
      front - back - 0.24,
      0.16,
    );
    const pipeX = side + sign * 0.3;
    cable(
      [
        [pipeX, back, 1.47],
        [pipeX, back + 0.32, 1.12],
        [pipeX, rows - 0.31, 1.12],
        [pipeX, rows + 0.32, 0.74],
      ],
      15,
      "#3b4b58",
    );
    cable(
      [
        [pipeX - sign * 0.065, back, -1.1],
        [pipeX - sign * 0.065, rows, -1.1],
        [pipeX - sign * 0.065, rows + 0.5, -1.54],
      ],
      22,
      "#594838",
      "#92755b",
    );
    for (let y = back + 0.48; y <= rows; y += 1.27) {
      const lampX = side + sign * 0.41;
      beam(lampX - 0.085, y, 0.38, 0.17, 0.24, 0.13, true);
      face(
        [
          [lampX - 0.07, y + 0.244, 0.409],
          [lampX + 0.07, y + 0.244, 0.409],
          [lampX + 0.07, y + 0.244, 0.474],
          [lampX - 0.07, y + 0.244, 0.474],
        ],
        "#c1f7ff",
        light,
      );
      lightAt(lampX, y + 0.17, 0.465, light, 64);
    }
  }

  for (const x of [0.03, cols - 1.04]) {
    const y = back + 0.08;
    beam(x, y, 0.39, 1.01, 0.25, 0.93);
    face(
      [
        [x + 0.085, y + 0.258, 0.46],
        [x + 0.925, y + 0.258, 0.46],
        [x + 0.925, y + 0.258, 1.24],
        [x + 0.085, y + 0.258, 1.24],
      ],
      "#090f16",
      "#1d2b35",
      "#71828c",
    );
    for (let slat = 0; slat < 6; slat++) {
      const z = 0.52 + slat * 0.112;
      beam(x + 0.115, y + 0.272, z, 0.78, 0.075, 0.036);
    }
    lightAt(x + 0.5, y + 0.37, 0.61, light, 80);
  }

  beam(left + 0.2, back + 0.28, -0.21, right - left - 0.4, 0.3, 0.17);
  cable(
    [
      [left + 0.47, back + 0.28, 0.23],
      [left + 0.75, back + 0.28, 0.02],
      [right - 0.77, back + 0.28, 0.02],
      [right - 0.44, back + 0.28, 0.21],
    ],
    12,
    "#58656a",
  );
  for (let x = left + 0.35; x < right - 0.3; x += 0.23) {
    const y = back + 0.548;
    face(
      [
        [x, y, -0.16],
        [x + 0.09, y, -0.16],
        [x + 0.155, y, -0.055],
        [x + 0.065, y, -0.055],
      ],
      "#998142",
      "#6d542b",
    );
  }

  for (let y = back + 0.55; y < rows + 0.45; y += 1.16) {
    beam(left + 0.46, y, -2.67, right - left - 0.92, 0.14, 0.22, true);
    for (let x = 0.27; x < cols; x += 1.12) {
      beam(x, y, -3.25, 0.14, 0.16, 1.42);
      cable(
        [
          [x - 0.22, y + 0.11, -2.86],
          [x + 0.47, y + 0.11, -2.4],
          [x + 0.92, y + 0.11, -2.86],
        ],
        4,
        "#313b40",
      );
    }
  }
  const glow = ctx.createRadialGradient(
    width * 0.5,
    height * 0.94,
    36,
    width * 0.5,
    height * 0.94,
    width * 0.49,
  );
  glow.addColorStop(0, pit + "75");
  glow.addColorStop(0.55, pit + "23");
  glow.addColorStop(1, pit + "00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, height * 0.46, width, height * 0.54);

  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    width * 0.26,
    width * 0.5,
    height * 0.46,
    width * 0.61,
  );
  vignette.addColorStop(0, "#03071000");
  vignette.addColorStop(1, "#030710b0");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}
