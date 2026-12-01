import { courses, project, segment, type Track } from "./tracks";

const ground: Record<string, [string, string]> = {
  sunny: ["#b7d985", "#537f50"],
  candy: ["#ffe0d8", "#c279ae"],
  jungle: ["#659b69", "#274e4b"],
  ice: ["#9fd6e4", "#46698e"],
  volcano: ["#815862", "#351f32"],
  rainbow: ["#605a99", "#211e46"],
};

export function paintBiome(
  ctx: CanvasRenderingContext2D,
  map: Track,
  random: () => number,
) {
  const [light, dark] = ground[map.id];
  const path = courses[map.id];
  const air = ctx.createLinearGradient(0, 120, 1660, 1080);
  air.addColorStop(0, light);
  air.addColorStop(1, dark);
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, 1920, 1080);

  function oval(
    x: number,
    y: number,
    a: number,
    b: number,
    color: string | CanvasGradient,
  ) {
    ctx.beginPath();
    ctx.ellipse(x, y, a, b, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function poly(points: number[][], color: string) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }
  for (let i = 0; i < 1300; i++) {
    ctx.fillStyle = i % 3 ? "#ffffff19" : "#10233722";
    ctx.fillRect(random() * 1920, random() * 1080, 1 + random() * 3, 1);
  }
  let landmark = { x: 960, y: 550, room: 0 };
  for (let y = 330; y < 760; y += 44)
    for (let x = 405; x < 1500; x += 51) {
      const clearance = project(x, y, path).distance - map.width / 2;
      const cut = map.shortcut
        ? segment(x, y, map.nodes[map.shortcut[0]], map.nodes[map.shortcut[1]])
            .distance - 50
        : clearance;
      const room = Math.min(clearance, cut);
      if (room > landmark.room) landmark = { x, y, room };
    }
  const size = Math.min(140, landmark.room * 0.75);
  if (size >= 35) {
    ctx.save();
    ctx.translate(landmark.x, landmark.y);
    ctx.scale(size / 100, size / 100);
    oval(12, 18, 100, 66, "#20264363");
    switch (map.id) {
      case "sunny":
        oval(0, 0, 100, 67, "#466f57");
        oval(0, 0, 85, 53, "#8ecc9b");
        oval(-12, -8, 56, 26, "#b9e4b18a");
        for (let i = 0; i < 6; i++)
          oval(-64 + i * 23, 46 + (i % 2) * 5, 12, 7, "#d7b883");
        break;
      case "candy":
        oval(0, 0, 94, 67, "#a95d9a");
        oval(0, -11, 88, 63, "#faabbb");
        for (let i = 0; i < 12; i++) {
          const a = (i * Math.PI) / 6;
          oval(
            Math.cos(a) * 67,
            -11 + Math.sin(a) * 46,
            8,
            7,
            i % 2 ? "#fff1bf" : "#c975a8",
          );
        }
        oval(0, -14, 39, 30, "#ffe7cb");
        oval(-9, -19, 21, 12, "#fff6dc");
        break;
      case "jungle":
        for (let i = 0; i < 4; i++) {
          const d = 92 - i * 17,
            y = 36 - i * 23;
          poly(
            [
              [-d, y],
              [d, y],
              [d - 15, y + 16],
              [-d + 15, y + 16],
            ],
            "#345749",
          );
          poly(
            [
              [-d, y],
              [-d + 16, y - 23],
              [d - 16, y - 23],
              [d, y],
            ],
            i % 2 ? "#a29775" : "#7b8060",
          );
        }
        poly(
          [
            [-27, -54],
            [27, -54],
            [20, -35],
            [-20, -35],
          ],
          "#314938",
        );
        break;
      case "ice":
        poly(
          [
            [-100, 4],
            [-65, -51],
            [25, -67],
            [94, -26],
            [106, 30],
            [56, 64],
            [-58, 55],
          ],
          "#5889ab",
        );
        poly(
          [
            [-100, 4],
            [-65, -51],
            [25, -67],
            [9, 2],
            [-58, 55],
          ],
          "#b1ebf2",
        );
        poly(
          [
            [25, -67],
            [94, -26],
            [9, 2],
            [-65, -51],
          ],
          "#e5fbfb",
        );
        poly(
          [
            [9, 2],
            [94, -26],
            [106, 30],
            [56, 64],
          ],
          "#76bacd",
        );
        break;
      case "volcano":
        oval(0, 5, 100, 68, "#482738");
        oval(-3, -8, 86, 57, "#834d52");
        oval(-7, -16, 63, 42, "#aa5550");
        oval(-9, -20, 51, 32, "#d9694d");
        oval(-17, -24, 35, 19, "#ffa761");
        oval(5, -12, 22, 10, "#ffd286");
        break;
      case "rainbow":
        for (const [x, y, r] of [
          [-55, 10, 50],
          [-20, -18, 59],
          [37, -9, 52],
          [65, 14, 35],
        ])
          oval(x, y, r, r * 0.51, "#d1bae5a8");
        poly(
          [
            [0, -62],
            [9, -18],
            [42, -8],
            [10, 3],
            [0, 38],
            [-9, 3],
            [-41, -8],
            [-9, -18],
          ],
          "#ffdfabd9",
        );
        break;
    }
    ctx.restore();
  }
  for (let row = 0; row < 8; row++)
    for (let col = 0; col < 15; col++) {
      const x = 37 + col * 132 + random() * 62,
        y = 131 + row * 125 + random() * 48;
      const r = 25 + random() * 28;
      if (size >= 35 && Math.hypot(x - landmark.x, y - landmark.y) < size + r)
        continue;
      if (
        project(x, y, path).distance < map.width / 2 + r + 11 ||
        (map.shortcut &&
          segment(x, y, map.nodes[map.shortcut[0]], map.nodes[map.shortcut[1]])
            .distance <
            r + 48)
      )
        continue;
      const odd = (row + col) % 2;
      switch (map.id) {
        case "sunny":
        case "jungle": {
          const jungle = map.id === "jungle";
          oval(x + 15, y + 13, r * 1.08, r * 0.56, "#143a3c68");
          poly(
            [
              [x - 5, y + 10],
              [x + 5, y + 10],
              [x + 4, y - r * 0.5],
              [x - 4, y - r * 0.5],
            ],
            "#795740",
          );
          for (const [dx, dy, scale] of [
            [-0.48, 0, 0.61],
            [0.46, 0.08, 0.65],
            [0.04, -0.35, 0.82],
          ]) {
            oval(
              x + dx * r,
              y + dy * r,
              r * scale,
              r * scale * 0.76,
              jungle ? "#315f4b" : "#4e8d51",
            );
            oval(
              x + (dx - 0.08) * r,
              y + (dy - 0.13) * r,
              r * scale * 0.84,
              r * scale * 0.56,
              jungle ? (odd ? "#488454" : "#619c5c") : "#86b960",
            );
          }
          if (jungle) {
            for (let j = 0; j < 4; j++)
              oval(
                x + (j - 1.5) * 9,
                y + r * 0.52 + (j % 2) * 5,
                3,
                3,
                "#f3af68",
              );
          } else {
            for (let j = 0; j < 5; j++)
              oval(
                x + (j - 2) * 10,
                y + r * 0.51 + (j % 2) * 6,
                3,
                2,
                "#fff4c2",
              );
          }
          break;
        }
        case "candy": {
          oval(x + 12, y + 14, r, r * 0.44, "#67365545");
          poly(
            [
              [x - 4, y + 15],
              [x + 4, y + 15],
              [x + 4, y - r * 0.6],
              [x - 4, y - r * 0.6],
            ],
            "#fff0cb",
          );
          const swirl = ctx.createRadialGradient(
            x - r * 0.22,
            y - r * 0.59,
            1,
            x,
            y - r * 0.35,
            r * 0.76,
          );
          swirl.addColorStop(0, "#fff8de");
          swirl.addColorStop(1, odd ? "#be6ca5" : "#de768b");
          oval(x, y - r * 0.35, r * 0.74, r * 0.72, swirl);
          ctx.beginPath();
          for (let i = 0; i <= 38; i++) {
            const a = i * 0.22,
              d = i * r * 0.016;
            const sx = x + Math.cos(a) * d,
              sy = y - r * 0.35 + Math.sin(a) * d;
            if (i) ctx.lineTo(sx, sy);
            else ctx.moveTo(sx, sy);
          }
          ctx.strokeStyle = "#fff4d6d0";
          ctx.lineWidth = 4;
          ctx.stroke();
          break;
        }
        case "ice":
        case "volcano": {
          const ice = map.id === "ice";
          oval(x + 16, y + 17, r * 1.18, r * 0.51, "#1d23365e");
          poly(
            [
              [x - r, y + 10],
              [x - r * 0.43, y - r * 0.62],
              [x + r * 0.21, y - r * 0.87],
              [x + r, y + 8],
              [x + r * 0.37, y + r * 0.46],
            ],
            ice ? "#c6e8f3" : "#4e3040",
          );
          poly(
            [
              [x - r, y + 10],
              [x + r * 0.21, y - r * 0.87],
              [x + r * 0.18, y + r * 0.29],
            ],
            ice ? "#edfcff" : "#98615e",
          );
          poly(
            [
              [x + r * 0.21, y - r * 0.87],
              [x + r, y + 8],
              [x + r * 0.37, y + r * 0.46],
            ],
            ice ? "#6495ba" : "#623e51",
          );
          if (!ice)
            oval(x - r * 0.38, y + r * 0.38, r * 0.78, r * 0.13, "#ff936b93");
          break;
        }
        case "rainbow": {
          oval(x + 13, y + 11, r * 1.21, r * 0.45, "#231e4c64");
          for (const [dx, dy, s] of [
            [-0.58, 0.04, 0.56],
            [0, -0.28, 0.8],
            [0.63, 0.05, 0.56],
          ])
            oval(
              x + dx * r,
              y + dy * r,
              r * s,
              r * s * 0.51,
              odd ? "#d5b7e5a3" : "#a6ddee9d",
            );
          poly(
            [
              [x, y - 8],
              [x + 3, y],
              [x + 11, y + 3],
              [x + 3, y + 6],
              [x, y + 14],
              [x - 3, y + 6],
              [x - 11, y + 3],
              [x - 3, y],
            ],
            "#fff0d4c0",
          );
          break;
        }
      }
    }
}
