import type Phaser from "phaser";
import { courses, gate, type Track } from "./tracks";
import { paintScenery } from "./scenery";
import { paintBiome } from "./biomes";

export function createTrackArt(
  textures: Phaser.Textures.TextureManager,
  map: Track,
) {
  const key = "kart-track-" + map.id;
  if (textures.exists(key)) return key;
  const tex = textures.createCanvas(key, 1920, 1080)!;
  const ctx = tex.getContext(),
    path = courses[map.id];
  const dark = ["neon", "rainbow", "volcano"].includes(map.id);
  let seed = map.id.charCodeAt(0) * 111;
  const next = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
  const rect = (
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string,
  ) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const city = map.id === "neon",
    dirt = map.id === "desert";
  if (city || dirt) paintScenery(ctx, map, next);
  else paintBiome(ctx, map, next);
  // Put the lighting into the scenery texture before painting the road.
  for (const [x, y] of [
    [180, 95],
    [1720, 125],
    [1800, 920],
    [133, 963],
  ]) {
    const light = ctx.createRadialGradient(x, y, 10, x, y, 310);
    light.addColorStop(0, map.accent + "7a");
    light.addColorStop(0.28, map.accent + "27");
    light.addColorStop(1, map.accent + "00");
    ctx.fillStyle = light;
    ctx.fillRect(x - 310, y - 310, 620, 620);
  }
  function line(
    points: [number, number][],
    width: number,
    color: string | CanvasGradient,
    closed = false,
    cap: CanvasLineCap = "round",
  ) {
    ctx.beginPath();
    for (const [i, p] of points.entries()) {
      if (i) ctx.lineTo(...p);
      else ctx.moveTo(...p);
    }
    if (closed) ctx.closePath();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineJoin = "round";
    ctx.lineCap = cap;
    ctx.stroke();
  }
  const trackWidth = map.width;
  if (city) {
    line(path, trackWidth + 54, "#253343", true);
    line(path, trackWidth + 43, "#b3bebc", true);
    ctx.setLineDash([2, 11]);
    line(path, trackWidth + 38, "#718e98", true, "butt");
    ctx.setLineDash([]);
    line(path, trackWidth + 28, "#ae746d", true);
  }
  if (map.shortcut) {
    const points = map.shortcut.map((i) => map.nodes[i]);
    line(points, trackWidth * 0.48, "#25343e");
    line(points, trackWidth * 0.37, map.id === "neon" ? "#6a668b" : "#a18762");
    ctx.setLineDash([14, 12]);
    line(points, 3, map.accent);
    ctx.setLineDash([]);
  }
  line(
    path.map(([x, y]) => [x + 5, y + 13]),
    trackWidth + 35,
    "#15212b64",
    true,
  );
  line(
    path,
    trackWidth + 22,
    city || dirt ? "#f6e7cd" : dark ? "#253144" : "#fbf1cf",
    true,
  );
  if (city || dirt) {
    ctx.setLineDash([15, 22]);
    line(path, trackWidth + 20, city ? "#d87577" : "#c95d4d", true, "butt");
    ctx.setLineDash([]);
  } else {
    const laneColors: Record<string, string> = {
      sunny: "#ce6b56",
      candy: "#d781ac",
      jungle: "#9f714e",
      ice: "#7dc7e3",
      volcano: "#d67559",
    };
    if (map.id === "rainbow") {
      const rainbow = ctx.createLinearGradient(160, 0, 1760, 1080);
      [
        "#f291af",
        "#ffc587",
        "#ffe6a0",
        "#88e0c8",
        "#9badf6",
        "#e5a6ed",
      ].forEach((color, i) => rainbow.addColorStop(i / 5, color));
      line(path, trackWidth + 13, rainbow, true);
    } else {
      line(path, trackWidth + 14, map.accent, true);
      ctx.setLineDash([19, 22]);
      line(path, trackWidth + 14, laneColors[map.id], true, "butt");
      ctx.setLineDash([]);
    }
  }
  line(path, trackWidth, dirt ? "#b68452" : city ? "#505a72" : map.road, true);
  line(path, trackWidth - 22, "#ffffff0a", true);
  for (
    let i = 0;
    !city && !dirt && map.id !== "rainbow" && i < path.length;
    i += 2
  ) {
    const [x, y] = path[i],
      nextPoint = path[(i + 1) % path.length];
    const a = Math.atan2(nextPoint[1] - y, nextPoint[0] - x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    for (const side of [-1, 1])
      rect(
        -13,
        side * (trackWidth / 2 + 3) - 2,
        26,
        4,
        1,
        map.id === "neon" ? "#bca2ed" : i % 4 ? "#f5edcf" : "#ed9d89",
      );
    ctx.restore();
  }
  ctx.setLineDash([18, 20]);
  line(path, 2.4, dark ? "#e5dbff59" : "#ffe3b65e", true);
  ctx.setLineDash([]);
  if (city)
    for (const node of [2, 5, 10, 14]) {
      const [x, y] = path[gate(node) + 3],
        b = path[gate(node) + 4];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.atan2(b[1] - y, b[0] - x));
      for (let j = -5; j <= 5; j++)
        rect(-11, j * 12 - 3, 22, 6, 1, "#e8e6d9a6");
      ctx.restore();
    }
  if (dirt) {
    for (let i = 0; i < 1100; i++) {
      const index = Math.floor(next() * path.length);
      const [x, y] = path[index],
        b = path[(index + 1) % path.length];
      const a = Math.atan2(b[1] - y, b[0] - x),
        offset = (next() - 0.5) * trackWidth * 0.83;
      const length = next() * 16;
      ctx.save();
      ctx.translate(x - Math.sin(a) * offset, y + Math.cos(a) * offset);
      ctx.rotate(a);
      rect(-length / 2, 0, length, 1, 0, i % 2 ? "#fbe2a947" : "#67442340");
      ctx.restore();
    }
  }
  if (map.gaps) {
    const gap = path.slice(gate(map.gaps[0]), gate(map.gaps[1] + 1));
    line(gap, trackWidth + 22, "#51446d");
    line(gap, trackWidth, "#68568b");
    ctx.setLineDash([13, 15]);
    line(gap, 3, "#e7b4ea");
    ctx.setLineDash([]);
  }
  for (const [node, surface] of map.zones) {
    const points = path.slice(gate(node), gate(node + 1) + 1);
    const tones = {
      boost: "#609c98",
      mud: "#967658",
      ice: "#8cd4e280",
      sand: "#b68c6f",
      jump: "#7f82bf",
      lava: "#a45257",
    };
    line(points, trackWidth * 0.8, tones[surface]);
    if (surface === "boost" || surface === "jump") {
      const a = points[1],
        b = points[3],
        angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
      ctx.save();
      ctx.translate(b[0], b[1]);
      ctx.rotate(angle);
      for (let i = -1; i <= 1; i++)
        line(
          [
            [i * 21 - 7, -19],
            [i * 21 + 5, 0],
            [i * 21 - 7, 19],
          ],
          5,
          "#dcfff3",
        );
      ctx.restore();
    }
  }
  const start = path[0],
    nextPoint = path[1],
    prevPoint = path.at(-1)!;
  const a = Math.atan2(
    nextPoint[1] - prevPoint[1],
    nextPoint[0] - prevPoint[0],
  );
  ctx.save();
  ctx.translate(...start);
  ctx.rotate(a);
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 10; j++)
      rect(
        i * 10 - 10,
        (j * trackWidth) / 10 - trackWidth / 2,
        10,
        trackWidth / 10,
        0,
        (i + j) % 2 ? "#f4eee1" : "#262b37",
      );
  ctx.restore();
  tex.refresh();
  return key;
}
