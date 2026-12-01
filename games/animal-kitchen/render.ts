import { colors, type World } from "../../packages/shared/model";
import {
  counterHalf,
  ingredients,
  kitchenById,
  kitchenProjection,
  layout,
  recipes,
  stationNames,
  tile,
  type Recipe,
} from "./config";
import { stationReadout, type Item, type Kitchen, type Station } from "./index";

import { paintFrontPlanters, paintSurround, paintVenue } from "./venue";

type Context = CanvasRenderingContext2D;
type View = { x: number; y: number; width: number; height: number };
function shape(
  c: Context,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string | CanvasGradient,
  r = 6,
) {
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function oval(c: Context, x: number, y: number, rx: number, ry: number, fill: string) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 7);
  c.fill();
}
function text(c: Context, label: string, x: number, y: number, size: number, fill = "#fff5de") {
  c.fillStyle = fill;
  c.font = "800 " + size + "px system-ui, sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(label, x, y);
}
export function foodArt(c: Context, kind: keyof typeof ingredients, x: number, y: number, cut = false, cooked = false) {
  c.save();
  c.translate(x, y);
  if (cut) {
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate((i - 1.5) * 6, (i % 2) * 5 - 2);
      c.rotate(i * .37 - .5);
      shape(c, -5, -5, 11, 10, cooked ? "#ae6538" : ingredients[kind].color, kind === "lettuce" ? 2 : 4);
      shape(c, -3, -3, 6, 2, "rgba(255,240,198,.5)", 1);
      c.restore();
    }
  } else if (kind === "lettuce") {
    oval(c, 0, 3, 13, 10, "#397439");
    for (let i = 0; i < 7; i++) {
      const a = i * 6.28 / 7;
      oval(c, Math.cos(a) * 7, Math.sin(a) * 5, 6, 5, i % 2 ? "#8cd95d" : "#58b552");
    }
    oval(c, 0, 0, 5, 4, "#cce77b");
  } else if (kind === "tomato") {
    oval(c, 0, 1, 12, 10, "#ba3533");
    oval(c, -1, -2, 11, 8, "#f0644a");
    oval(c, -5, -5, 4, 2, "#ffa67c");
    oval(c, 1, -8, 6, 2.5, "#387e48");
  } else {
    shape(c, -4, -2, 8, 13, "#eac99c", 3);
    oval(c, 0, -3, 13, 7, "#9d5b3f");
    oval(c, -1, -5, 11, 5, "#ce936b");
    oval(c, -5, -6, 3, 1.5, "#efbf92");
  }
  c.restore();
}
function plate(c: Context, x: number, y: number, dirty = false) {
  oval(c, x, y + 3, 20, 12, "#94998d");
  oval(c, x, y, 20, 12, "#fff3d8");
  oval(c, x, y, 15, 8, dirty ? "#cba077" : "#dfded0");
  if (dirty) {
    oval(c, x + 6, y - 3, 5, 3, "#936343");
    oval(c, x - 4, y + 2, 5, 2, "#a9714e");
  }
}
export function dishArt(c: Context, id: Recipe, x: number, y: number) {
  const r = recipes[id];
  plate(c, x, y);
  if (r.steps[0].stage === "cooked") {
    oval(c, x, y - 2, 15, 10, "#7e4234");
    oval(c, x, y - 5, 15, 8, "#d5844a");
    oval(c, x, y - 6, 11, 6, r.color);
    oval(c, x + 4, y - 7, 2, 1, "#8aba52");
    oval(c, x - 3, y - 4, 3, 1.4, "#f5d395");
  } else {
    foodArt(c, "lettuce", x, y - 4);
    if (r.steps.length > 1) {
      oval(c, x - 9, y, 5, 3, "#f26448");
      oval(c, x + 8, y - 3, 6, 4, "#f47755");
      oval(c, x + 1, y + 3, 4, 3, "#e55340");
    }
  }
}
function tool(c: Context, x: number, y: number) {
  shape(c, x - 7, y - 14, 14, 23, "#bd3a44", 5);
  shape(c, x - 5, y - 13, 5, 19, "#f56d5a", 3);
  shape(c, x - 5, y - 18, 12, 5, "#383942", 2);
  shape(c, x - 6, y - 4, 12, 5, "#ffe3a1", 2);
}
export function itemArt(c: Context, item: Item, x: number, y: number) {
  if (item.kind === "tool") return tool(c, x, y);
  if (item.kind === "plate") {
    plate(c, x, y, item.dirty);
    item.steps.forEach((part, index) => foodArt(c, part.ingredient, x + (index - (item.steps.length - 1) / 2) * 12, y - 4, true, part.stage === "cooked"));
  } else if (item.stage === "burnt") oval(c, x, y, 14, 6, "#292627");
  else foodArt(c, item.kind, x, y, item.stage !== "raw", item.stage === "cooked");
}

function stationArt(
  c: Context,
  s: Station,
  x: number,
  y: number,
  time: number,
  working: boolean,
  count: number,
) {
  const k = s.kind;
  if (k === "lettuce" || k === "tomato" || k === "mushroom") {
    shape(c, x - 27, y - 21, 54, 32, "#86533c", 4);
    shape(c, x - 24, y - 18, 48, 26, "#a97151", 3);
    for (const offset of [-14, 0, 14])
      foodArt(c, k, x + offset, y - 5 + Math.abs(offset) * 0.12);
  } else if (k === "board") {
    shape(c, x - 25, y - 18, 50, 29, "#a76f51", 5);
    shape(c, x - 25, y - 21, 50, 27, "#e9ae76", 5);
    c.save();
    c.translate(x + 12, y - 10);
    c.rotate(working ? Math.sin(time * 23) * 0.6 : -0.36);
    shape(c, -15, -3, 21, 7, "#f8f4e2", 2);
    shape(c, 5, -2, 9, 5, "#514141", 2);
    c.restore();
  } else if (k === "stove") {
    shape(c, x - 25, y - 21, 50, 34, "#686a69", 6);
    oval(c, x, y + 1, 22, 12, "#302c36");
    if (s.item) oval(c, x, y + 3, 17, 9, "#ff9e43");
    oval(c, x, y - 5, 18, 12, "#42525b");
    shape(c, x + 13, y - 7, 16, 5, "#3a4149", 2);
    oval(c, x, y - 8, 15, 8, "#687d7f");
  } else if (k === "sink") {
    shape(c, x - 27, y - 21, 54, 32, "#97b7b2", 5);
    shape(c, x - 22, y - 16, 44, 24, "#427b81", 6);
    shape(c, x - 4, y - 26, 8, 15, "#e2eeee", 3);
    if (working)
      for (let i = 0; i < 5; i++)
        oval(
          c,
          x + i * 7 - 14,
          y - 8 + Math.sin(time * 12 + i) * 6,
          4,
          4,
          "#e5ffff",
        );
  } else if (k === "serve") {
    shape(c, x - 29, y - 22, 58, 34, "#527d62", 6);
    shape(c, x - 25, y - 18, 50, 26, "#74ad72");
    text(c, "↑", x - 5, y - 5, 27);
    oval(c, x + 18, y + 3, 8, 4, "#7c4a2a");
    oval(c, x + 18, y, 6, 5, "#f8c454");
  } else if (k === "plate" || k === "dirty") {
    for (let i = Math.min(3, count) - 1; i >= 0; i--)
      plate(c, x, y - i * 4 - 4, k === "dirty");
    if (!count) oval(c, x, y - 5, 20, 10, "#b9b9a2");
    text(c, String(count), x + 25, y + 5, 12, "#352a37");
  } else if (k === "assembly") {
    shape(c, x - 25, y - 19, 50, 28, "#f8e7d6", 4);
    for (let i = 0; i < 6; i++)
      shape(c, x - 23 + i * 8, y - 18, 4, 26, "#d7766c77", 1);
    if (!s.item) oval(c, x, y - 5, 15, 8, "#fff4d6");
  } else if (k === "bin") {
    shape(c, x - 18, y - 19, 36, 28, "#5b6765", 6);
    oval(c, x, y - 15, 15, 8, "#292c35");
  } else if (k === "extinguisher" && count) tool(c, x, y - 4);
  if (s.item) itemArt(c, s.item, x, y - 9);
  if (working && k === "board" && s.item) {
    for (let i = 0; i < 6; i++) {
      const age = (time * 3.2 + i / 6) % 1;
      const direction = i % 2 ? -1 : 1;
      const bit =
        s.item.kind in ingredients
          ? ingredients[s.item.kind as keyof typeof ingredients].color
          : "#ffdda4";
      c.globalAlpha = (1 - age) * 0.88;
      shape(
        c,
        x + direction * (7 + age * (15 + i * 4)),
        y - 11 - Math.sin(age * Math.PI) * 15,
        3 + (i % 3),
        3,
        bit,
        1,
      );
    }
    c.globalAlpha = 1;
  }
  if (working && s.fire !== undefined) {
    for (let i = 0; i < 9; i++) {
      const age = (time * 2.5 + i / 9) % 1;
      oval(
        c,
        x + Math.sin(i * 2) * age * 24,
        y - 13 - age * 25,
        3 + age * 5,
        2 + age * 5,
        `rgba(206,240,255,${0.72 * (1 - age)})`,
      );
    }
  }

  if (k === "stove" && s.item && s.fire === undefined) {
    for (let i = 0; i < 3; i++) {
      const phase = (time * 0.85 + i / 3) % 1;
      oval(
        c,
        x + i * 8 - 8 + Math.sin(phase * 5) * 4,
        y - 17 - phase * 21,
        3 + phase * 5,
        3 + phase * 5,
        "rgba(255,252,219," + (1 - phase) * 0.6 + ")",
      );
    }
  }
  const fire = s.fire !== undefined;
  if (fire)
    for (let i = 0; i < 5; i++) {
      const h = 13 + Math.sin(time * 15 + i * 2) * 7 + (i % 2) * 6;
      oval(
        c,
        x + (i - 2) * 7,
        y - 11 - h / 2,
        6,
        h,
        i % 2 ? "#f74e3d" : "#ff933a",
      );
      oval(c, x + (i - 2) * 7, y - 12, 3, h * 0.5, "#ffdf72");
    }
}

function stationStatus(c: Context, s: Station) {
  const readout = stationReadout(s);
  if (!readout || (!readout.progress && readout.tone !== "danger")) return;
  const color = { work: "#a6e4e8", ready: "#aee581", danger: "#ff9a73" }[
    readout.tone
  ];
  const x = 5,
    y = -49,
    width = 54;
  shape(c, x - width / 2, y, width, 8, "#26313a", 4);
  shape(
    c,
    x - width / 2 + 1,
    y + 1,
    Math.max(0, (width - 2) * Math.min(1, readout.progress)),
    6,
    color,
    3,
  );
  if (readout.tone !== "work")
    text(c, readout.tone === "danger" ? "!" : "✓", x, y - 10, 17, color);
}
const floors = new Map<string, HTMLCanvasElement>();
const floorRim = 14;
function floorArt(
  map: ReturnType<typeof kitchenById>,
  width: number,
  height: number,
) {
  const key = map.id + ":" + width + ":" + height;
  const cached = floors.get(key);
  if (cached) return cached;
  const image = document.createElement("canvas");
  image.width = width + 48;
  image.height = height + 108;
  const c = image.getContext("2d")!;
  c.translate(24, 58);
  c.fillStyle = map.trim;
  c.fillRect(-floorRim, -floorRim, width + 2 * floorRim, height + 2 * floorRim);
  c.fillStyle = map.floor;
  c.fillRect(0, 0, width, height);
  for (let y = 0; y < height; y += tile / 2) {
    for (let x = 0; x < width; x += tile / 2) {
      const odd = ((x + y) / (tile / 2)) % 2;
      shape(
        c,
        x + 1,
        y + 1,
        tile / 2 - 2,
        tile / 2 - 2,
        odd ? map.tile : map.floor,
        2,
      );
      if (odd) oval(c, x + tile / 4, y + tile / 4, 1.8, 1.8, "#fff0ca73");
    }
  }
  for (const x of [width * 0.24, width * 0.76]) {
    const light = c.createRadialGradient(x, 64, 10, x, 64, 131);
    light.addColorStop(0, "#fff1bc47");
    light.addColorStop(1, "#fff1bb00");
    c.fillStyle = light;
    c.fillRect(x - 131, 0, 262, 195);
  }
  floors.set(key, image);
  return image;
}

const venueLayers = new Map<string, HTMLCanvasElement>();
function venueLayer(key: string, width: number, height: number, paint: (c: Context) => void) {
  const cached = venueLayers.get(key);
  if (cached) return cached;
  const image = document.createElement("canvas");
  image.width = Math.ceil(width);
  image.height = Math.ceil(height);
  paint(image.getContext("2d")!);
  if (venueLayers.size >= 8) venueLayers.delete(venueLayers.keys().next().value!);
  venueLayers.set(key, image);
  return image;
}

function roomArt(
  c: Context,
  room: Pick<Kitchen, "width" | "height" | "stations">,
  mapId: string,
  box: View,
  time: number,
  world?: World,
  team = 0,
  previous?: World,
  blend = 1,
  preview = false,
) {
  const map = kitchenById(mapId);
  const { sx, sy, skew } = kitchenProjection;
  const scale = Math.min(
    box.width / (room.width * sx + room.height * -skew + 240),
    box.height / (room.height * sy + 255),
  );
  const point = (x: number, y: number) => ({
    x:
      box.x +
      box.width / 2 +
      ((x - room.width / 2) * sx + (y - room.height / 2) * skew) * scale,
    y: box.y + box.height / 2 + ((y - room.height / 2) * sy + 59) * scale,
  });
  const garden = map.id === "garden-lodge";
  const scenery = venueLayer(
    [map.id, room.width, room.height, box.width, box.height].join(":"),
    box.width,
    box.height,
    (layer) => paintSurround(layer, room.width, room.height, (x, y) => {
      const p = point(x, y);
      return { x: p.x - box.x, y: p.y - box.y };
    }, scale, garden, map.title),
  );
  c.drawImage(scenery, box.x, box.y);
  if (!preview && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    c.save();
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const phase = time * .8 + i * 1.71;
        const p = point(side < 0 ? -63 : room.width + 63, room.height * (.12 + i * .10));
        const x = p.x + Math.sin(phase) * 22 * scale;
        const y = p.y - (28 + Math.cos(phase * .75) * 17) * scale;
        c.globalAlpha = .30 + Math.sin(phase + i) * .22;
        oval(c, x, y, 5 * scale, 5 * scale, garden ? "#dafa7977" : "#ffbd7b77");
        oval(c, x, y, 1.8 * scale, 1.8 * scale, garden ? "#edffac" : "#ffe0a8");
      }
    }
    c.restore();
  }
  const backRight = point(room.width + floorRim, -floorRim);
  const frontRight = point(room.width + floorRim, room.height + floorRim);
  const frontLeft = point(-floorRim, room.height + floorRim);
  const depth = 12 * scale;
  const face = (a: typeof frontLeft, b: typeof frontLeft, color: string) => {
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x, b.y);
    c.lineTo(b.x, b.y + depth);
    c.lineTo(a.x, a.y + depth);
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  face(backRight, frontRight, "#523a43");
  face(frontRight, frontLeft, "#744d48");
  const origin = point(0, 0);
  c.save();
  c.transform(sx * scale, 0, skew * scale, sy * scale, origin.x, origin.y);
  c.drawImage(floorArt(map, room.width, room.height), -24, -58);
  c.restore();
  const records: { y: number; draw: () => void }[] = [];
  const status: (() => void)[] = [];
  const data = world?.kitchen;
  const actual = data?.kitchens[team];
  const chefs =
    world?.players.filter(
      (p) => data?.chefs[p.id].team === team && (p.online || p.bot),
    ) ?? [];
  const working = new Set(chefs.map((p) => data?.chefs[p.id].working));
  const focused = new Set(chefs.map((p) => data?.chefs[p.id].focus));
  function at(x: number, y: number, draw: () => void) {
    const pos = point(x, y);
    c.save();
    c.translate(pos.x, pos.y);
    c.scale(scale, scale);
    draw();
    c.restore();
  }
  const raised = 19 * scale;
  function cabinet(x: number, y: number, warm: boolean, highlighted: boolean) {
    const tilePoints = [
      point(x - counterHalf, y - counterHalf),
      point(x + counterHalf, y - counterHalf),
      point(x + counterHalf, y + counterHalf),
      point(x - counterHalf, y + counterHalf),
    ];
    const top = tilePoints.map((p) => ({ x: p.x, y: p.y - raised }));
    function polygon(points: typeof top, color: string | CanvasGradient) {
      c.beginPath();
      points.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.closePath();
      c.fillStyle = color;
      c.fill();
    }
    const front = c.createLinearGradient(
      0,
      top[2].y,
      0,
      tilePoints[2].y + 0.01,
    );
    front.addColorStop(0, warm ? "#b27a5c" : "#68948b");
    front.addColorStop(0.18, warm ? "#8e5645" : "#3e6c68");
    front.addColorStop(1, warm ? "#53333a" : "#263f4b");
    polygon(
      [top[1], top[2], tilePoints[2], tilePoints[1]],
      warm ? "#6c433a" : "#355653",
    );
    polygon([top[3], top[2], tilePoints[2], tilePoints[3]], front);
    const surface = c.createLinearGradient(0, top[1].y, 0, top[2].y + 0.01);
    surface.addColorStop(0, warm ? "#c08561" : "#a9b1a3");
    surface.addColorStop(0.28, warm ? "#efbe83" : "#f0e7d0");
    surface.addColorStop(1, warm ? "#c79464" : "#bdb5a0");
    polygon(top, surface);
    const frontY = top[2].y;
    const rim = c.createLinearGradient(0, frontY, 0, frontY + 5 * scale);
    rim.addColorStop(0, highlighted ? "#fff0a2" : "#ffefd1");
    rim.addColorStop(1, highlighted ? "#efa44f" : warm ? "#a16d50" : "#948c79");
    c.fillStyle = rim;
    c.fillRect(top[3].x, frontY, top[2].x - top[3].x, 5 * scale);
    // A narrow seam marks each appliance; the worktop still reaches its neighbor.
    c.beginPath();
    c.moveTo(top[0].x, top[0].y);
    c.lineTo(top[3].x, top[3].y);
    c.strokeStyle = "#483b332c";
    c.lineWidth = Math.max(0.5, scale);
    c.stroke();
    const handleX = (top[2].x + top[3].x) / 2;
    shape(
      c,
      handleX - 7 * scale,
      frontY + 10 * scale,
      14 * scale,
      2.5 * scale,
      "#ead4ad",
      scale,
    );
  }

  room.stations.forEach((s, index) => {
    const priorStation =
      previous?.roundKey === world?.roundKey
        ? previous?.kitchen?.kitchens[team]?.stations[index]
        : undefined;
    const x = priorStation
      ? priorStation.x + (s.x - priorStation.x) * blend
      : s.x;
    if (s.progress || s.fire !== undefined)
      status.push(() => at(x, s.y, () => stationStatus(c, s)));
    records.push({
      y: s.y + counterHalf,
      draw: () => {
        cabinet(
          x,
          s.y,
          s.kind === "counter" || s.kind in ingredients,
          focused.has(index),
        );
        at(x, s.y, () => {
          const count =
            s.kind === "plate"
              ? (actual?.clean.length ?? 3)
              : s.kind === "dirty"
                ? (actual?.plates.length ?? 0)
                : Number(actual?.tool ?? true);
          c.save();
          c.translate(0, -17);
          c.scale(0.83, 0.77);
          stationArt(c, s, 0, 0, time, working.has(index), count);
          c.restore();
          if (
            !preview &&
            (focused.has(index) || s.kind === "serve" || s.kind === "dirty")
          ) {
            const label = stationNames[s.kind];
            shape(
              c,
              -label.length * 3.4 - 5,
              25,
              label.length * 6.8 + 10,
              17,
              "#292334eb",
              5,
            );
            text(c, label, 0, 34, 11.5);
          }
        });
      },
    });
  });
  for (const loose of actual?.loose ?? [])
    records.push({
      y: loose.y,
      draw: () => at(loose.x, loose.y, () => itemArt(c, loose.item, 0, 0)),
    });
  for (const p of chefs) {
    const before =
      previous?.roundKey === world?.roundKey
        ? previous?.players.find((player) => player.id === p.id)
        : undefined;
    const x = before ? before.x + (p.x - before.x) * blend : p.x;
    const y = before ? before.y + (p.y - before.y) * blend : p.y;
    const chef = data!.chefs[p.id];
    records.push({
      y,
      draw: () =>
        at(x, y, () => {
          const motion = Math.hypot(p.vx, p.vy) > 25;
          if (p.dash > 0)
            for (let i = 1; i <= 4; i++) {
              const n = i * 11;
              oval(
                c,
                -p.fx * n,
                -p.fy * n * 0.65,
                18 - i * 2.7,
                7 - i,
                `rgba(250,230,182,${0.27 - i * 0.039})`,
              );
            }
          const bounce =
            Math.sin(time * (motion ? 18 : 4) + p.id) * (motion ? 3.5 : 1.4);
          const color = colors[p.id % colors.length];
          oval(c, p.dash ? -p.fx * 13 : 0, 3, p.dash ? 28 : 19, 9, "#39263860");
          oval(c, 0, 1, 18, 7, color);
          shape(c, -13, -23 + bounce, 26, 23, color, 8);
          shape(c, -8, -17 + bounce, 16, 13, "#fff5df", 4);
          if (avatar.complete && avatar.naturalWidth) {
            const cellWidth = avatar.naturalWidth / 6,
              cellHeight = avatar.naturalHeight / 10;
            c.drawImage(
              avatar,
              0,
              ((p.avatar ?? p.id) % 10) * cellHeight,
              cellWidth,
              cellHeight,
              -26,
              -52 + bounce,
              52,
              52,
            );
          }
          oval(c, -7, -44 + bounce, 7, 6, "#fff1d8");
          oval(c, 1, -47 + bounce, 8, 7, "#fff8e8");
          oval(c, 8, -43 + bounce, 6, 6, "#fff1d8");
          shape(c, -9, -44 + bounce, 18, 9, "#fff8e8", 4);
          if (chef.item)
            itemArt(c, chef.item, p.fx * 13, -14 + p.fy * 4 + bounce);
          if (chef.feedback?.kind === "good" && time - chef.feedback.at < 0.6) {
            const life = Math.max(0, (time - chef.feedback.at) / 0.6);
            for (let i = 0; i < 5; i++) {
              const dx = Math.sin(i * 2.4) * (19 + life * 19);
              oval(
                c,
                dx,
                -38 - life * (16 + i * 3),
                2.5,
                2.5,
                `rgba(255,218,134,${(1 - life) * 0.85})`,
              );
            }
          }
          const label = p.name.length > 16 ? p.name.slice(0, 15) + "…" : p.name;
          c.font = "800 13px system-ui";
          const nameWidth = c.measureText(label).width + 13;
          shape(c, -nameWidth / 2, -69, nameWidth, 18, "#2d2538ee", 7);
          text(c, label, 0, -60, 13, color);
        }),
    });
  }
  records.sort((a, b) => a.y - b.y).forEach((record) => record.draw());
  for (const flight of actual?.flights ?? [])
    at(flight.x, flight.y, () => {
      const phase = Math.max(0, Math.min(1, (time - flight.started) / 0.48));
      oval(c, 0, 3, 11, 5, "#39263850");
      itemArt(c, flight.item, 0, -12 - Math.sin(Math.PI * phase) * 23);
    });
  paintFrontPlanters(c, room.width, room.height, point, scale);
  status.forEach((draw) => draw());
}
const avatar = new Image();
avatar.src = "/art/wrestlers.png";

export function renderKitchen(c: Context, width: number, height: number, map: string, count: number, world?: World, previous?: World, blend = 1, preview = false) {
  const theme = kitchenById(map);
  const backdrop = venueLayer([theme.id, width, height].join(":"), width, height, (layer) =>
    paintVenue(layer, width, height, theme.id === "garden-lodge"),
  );
  c.drawImage(backdrop, 0, 0);
  const rooms = world?.kitchen?.kitchens ?? [layout(count, map)];
  rooms.forEach((room, i) => {
    const pane = width / rooms.length;
    roomArt(c, room, map, { x: i * pane + pane * .03, y: height * .02, width: pane * .94, height: height * .96 }, (world?.t ?? 0) + blend / 30, world, i, previous, blend, preview);
  });
}
