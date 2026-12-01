import { courses, project, segment, type Track } from "./tracks";

export function paintScenery(
  ctx: CanvasRenderingContext2D,
  map: Track,
  random: () => number,
) {
  const city = map.id === "neon";
  const path = courses[map.id];
  const safe = (x: number, y: number, margin: number) =>
    project(x, y, path).distance > map.width / 2 + margin &&
    (!map.shortcut ||
      segment(x, y, map.nodes[map.shortcut[0]], map.nodes[map.shortcut[1]])
        .distance >
        map.width * 0.26 + margin);
  const rect = (
    x: number,
    y: number,
    width: number,
    height: number,
    color: string,
  ) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };
  function polygon(points: number[][], color: string) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  function ellipse(
    x: number,
    y: number,
    rx: number,
    ry: number,
    color: string | CanvasGradient,
  ) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const atmosphere = ctx.createLinearGradient(0, 90, 1860, 1060);
  atmosphere.addColorStop(0, city ? "#293b58" : "#e6ba6d");
  atmosphere.addColorStop(0.48, city ? "#354a64" : "#d4a058");
  atmosphere.addColorStop(1, city ? "#202b48" : "#a96e45");
  ctx.fillStyle = atmosphere;
  ctx.fillRect(0, 0, 1920, 1080);
  if (city) {
    for (let x = 44; x < 1920; x += 118) rect(x, 138, 1, 942, "#a1c4cb2a");
    for (let y = 138; y < 1080; y += 58) rect(0, y, 1920, 1, "#a1c4cb2a");
  } else {
    for (let i = 0; i < 1500; i++) {
      const x = random() * 1920,
        y = random() * 1080;
      rect(x, y, 1 + random() * 4, 1, i % 2 ? "#fff2b43b" : "#77462136");
    }
  }

  for (let y = 188, row = 0; y < 1080; y += 117, row++) {
    for (let x = 43, column = 0; x < 1920; x += 119, column++) {
      const px = x + (row % 2) * 28 + random() * 18;
      const py = y + random() * 21;
      if (!safe(px, py, 52)) continue;
      if (city) {
        const variant = (row * 3 + column) % 5;
        if (variant === 0) {
          rect(px - 42, py - 37, 84, 74, "#8095a0");
          rect(px - 38, py - 33, 76, 66, "#385d5e");
          for (let i = 0; i < 4; i++) {
            const tx = px - 26 + i * 17,
              ty = py + (i % 2) * 9 - 9;
            ellipse(tx + 6, ty + 8, 11, 7, "#172b3e80");
            ellipse(tx, ty, 10, 12, i % 2 ? "#589b87" : "#79b699");
          }
          continue;
        }
        const w = 55 + random() * 36,
          h = 49 + random() * 29;
        const left = px - w / 2,
          top = py - h / 2;
        const side = 15 + variant * 3;
        rect(left - 5, top - 5, w + 16, h + 17, "#8496a0");
        polygon(
          [
            [left, top + h],
            [left + w, top + h],
            [left + w + side * 1.65, top + h + side],
            [left + side * 1.65, top + h + side],
          ],
          "#141b3090",
        );
        polygon(
          [
            [left + w, top],
            [left + w + side, top + side * 0.55],
            [left + w + side, top + h + side * 0.55],
            [left + w, top + h],
          ],
          "#324660",
        );
        polygon(
          [
            [left, top + h],
            [left + w, top + h],
            [left + w + side, top + h + side * 0.55],
            [left + side, top + h + side * 0.55],
          ],
          "#202d47",
        );
        rect(
          left,
          top,
          w,
          h,
          ["#759fa9", "#a093b0", "#8199ae", "#a28f81"][variant - 1],
        );
        rect(left + 5, top + 5, w - 10, h - 10, "#435871");
        rect(left + 8, top + 8, w - 16, 3, "#a7d2d9");
        rect(
          left + 12,
          top + 15,
          w * 0.4,
          h * 0.36,
          variant % 2 ? "#7b99b1" : "#866a98",
        );
        rect(left + 14, top + 17, w * 0.35, 4, "#e3c89d");
        for (let i = 0; i < 5; i++) {
          rect(
            left + 6 + (i * (w - 10)) / 5,
            top + h + 4,
            5,
            3,
            i % 3 ? "#91e1ce" : "#f5b8a6",
          );
        }
      } else {
        const size = 24 + random() * 22;
        ellipse(px + 18, py + 17, size * 1.25, size * 0.55, "#74472d54");
        const dune = ctx.createLinearGradient(
          px - size,
          py - size,
          px + size,
          py + size,
        );
        dune.addColorStop(0, "#f4ce82");
        dune.addColorStop(0.52, "#d69a51");
        dune.addColorStop(1, "#9d643e");
        ellipse(px, py, size, size * 0.66, dune);
        if ((row + column) % 3 === 0) {
          rect(px - 3, py - 19, 6, 25, "#80613c");
          for (let i = 0; i < 6; i++) {
            const a = (i * Math.PI) / 3;
            polygon(
              [
                [px, py - 20],
                [
                  px + Math.cos(a - 0.35) * 12,
                  py - 20 + Math.sin(a - 0.35) * 12,
                ],
                [px + Math.cos(a) * 24, py - 20 + Math.sin(a) * 24],
                [px + Math.cos(a + 0.5) * 11, py - 20 + Math.sin(a + 0.5) * 11],
              ],
              i % 2 ? "#4b7948" : "#82a458",
            );
          }
        }
      }
    }
  }
  if (!city)
    for (const [x, y, direction] of [
      [65, 241, Math.PI / 2],
      [690, 148, 0],
      [1400, 990, 0],
    ]) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(direction);
      rect(-84, -21, 176, 49, "#78513c66");
      rect(-87, -27, 174, 47, "#5e626a");
      for (let row = 0; row < 4; row++) {
        rect(-83, -23 + row * 10, 166, 9, row % 2 ? "#829da1" : "#a0b5b5");
        for (let i = 0; i < 20; i++)
          rect(
            -80 + i * 8.2,
            -21 + row * 10,
            4,
            5,
            ["#f1bf56", "#b86c6e", "#dae1d3", "#5c7390"][(i * 3 + row) % 4],
          );
      }
      rect(-89, 17, 178, 5, "#f1d8a2");
      ctx.restore();
    }
}
