import { prefs } from "../../packages/shared/audio";
import { colors, type World } from "../../packages/shared/model";
import { maps, weapons } from "./config";
import { obstacles } from "./index";

const W = 1600,
  H = 900;
const names = [
  "WALKER",
  "RUNNER",
  "TANK",
  "SPITTER",
  "BOMBER",
  "SCREAMER",
  "CHARGER",
  "MUTANT",
  "KING ZOMBO",
];
const shades = [
  "#a8b965",
  "#b5c86e",
  "#849e6f",
  "#9abc75",
  "#ddac59",
  "#9db5a5",
  "#84b6a4",
  "#b78dc2",
  "#9aba71",
];
const dimensions = [
  [17, 18],
  [14, 19],
  [27, 24],
  [19, 22],
  [22, 19],
  [15, 24],
  [25, 17],
  [29, 29],
  [41, 39],
];
const image = (url: string) => {
  const img = new Image();
  img.src = url;
  return img;
};
export const mapArt = (id: number) => "/zombie/map-" + id + ".webp";
function oval(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
function ring(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  color: string,
  width = 2,
  end = Math.PI * 2,
) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.arc(x, y, r, -Math.PI / 2, end - Math.PI / 2);
  c.stroke();
}
function box(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function polygon(
  c: CanvasRenderingContext2D,
  points: number[][],
  color: string,
) {
  c.fillStyle = color;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fill();
}
function zombieSprite(kind: number) {
  const sprite = document.createElement("canvas");
  sprite.width = 210;
  sprite.height = 210;
  const c = sprite.getContext("2d")!;
  const [x, y] = dimensions[kind],
    base = shades[kind];
  c.translate(105, 113);
  oval(c, 0, 16, x * 1.35, 11, "#100e1d66");
  oval(c, -x * 0.48, 13, x * 0.42, 8, "#222033");
  oval(c, x * 0.48, 13, x * 0.42, 8, "#222033");
  oval(c, 0, 3, x * 0.92, y * 0.8, "#212036");
  oval(c, 0, 1, x * 0.84, y * 0.7, kind >= 7 ? "#745261" : "#635769");
  oval(c, -x * 0.94, -4, x * 0.42, y * 0.54, base);
  oval(c, x * 0.93, 0, x * 0.38, y * 0.48, base);
  oval(c, 1, -y * 0.65, x * 1.05, y * 1.03, "#242637");
  oval(c, 1, -y * 0.7, x * 0.94, y * 0.94, base);
  oval(c, -x * 0.22, -y, x * 0.58, y * 0.48, "#e9f8ab28");
  if (kind === 1 || kind === 6)
    polygon(
      c,
      [
        [-x, -y],
        [0, -y * 1.8],
        [x * 0.9, -y],
        [0, -y * 1.1],
      ],
      "#465a56",
    );
  if (kind === 2 || kind === 7) {
    oval(c, -x, -y * 0.55, 9, 11, "#536763");
    oval(c, x, -y * 0.55, 10, 9, "#536763");
  }
  if (kind === 8) {
    polygon(
      c,
      [
        [-35, -63],
        [-44, -90],
        [-19, -80],
        [0, -101],
        [16, -78],
        [42, -88],
        [32, -62],
      ],
      "#634347",
    );
    polygon(
      c,
      [
        [-32, -66],
        [-39, -86],
        [-18, -76],
        [0, -96],
        [16, -74],
        [38, -84],
        [29, -65],
      ],
      "#f3be66",
    );
    oval(c, 0, -79, 5, 7, "#ee7490");
  }
  oval(c, -x * 0.36, -y * 0.83, x * 0.3, y * 0.23, "#2b3742");
  oval(c, x * 0.39, -y * 0.73, x * 0.25, y * 0.2, "#2b3742");
  oval(c, -x * 0.32, -y * 0.85, x * 0.15, y * 0.15, "#f3faad");
  oval(c, x * 0.38, -y * 0.74, x * 0.13, y * 0.12, "#f3faad");
  oval(
    c,
    x * 0.12,
    -y * 0.32,
    x * (kind === 5 ? 0.49 : 0.31),
    y * (kind === 5 ? 0.37 : 0.17),
    "#3a324b",
  );
  box(c, -x * 0.04, -y * 0.46, x * 0.17, y * 0.16, 2, "#f7dec7");
  if (kind === 3 || kind === 4)
    oval(c, 0, 3, x * 0.38, y * 0.3, kind === 3 ? "#8fdd8f" : "#f6da82");
  return sprite;
}
function label(
  c: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color = "#f5f1e8",
  size = 17,
) {
  c.font = "800 " + size + "px system-ui";
  c.textAlign = "center";
  c.lineWidth = 4;
  c.strokeStyle = "#151222";
  c.strokeText(text, x, y, 176);
  c.fillStyle = color;
  c.fillText(text, x, y, 176);
}
export function arena(canvas: HTMLCanvasElement) {
  const c = canvas.getContext("2d", { alpha: false })!;
  const backgrounds = maps.map((_, i) => image(mapArt(i)));
  const avatar = image("/art/wrestlers.png");
  const mushroom = image("/zombie/mushroom-rock.webp");
  const sprites = dimensions.map((_, i) => zombieSprite(i));
  let snapshot: World | undefined,
    received = 0,
    frame = 0;
  let positions = new Map<string, { x: number; y: number }>();
  let lastRound: number | undefined;
  let ambient = 0;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    const w = snapshot,
      z = w?.zombie,
      map = z?.map ?? 2;
    const art = backgrounds[map],
      t = w?.t ?? 0;
    ambient = now / 1000;
    c.fillStyle = maps[map].floor;
    c.fillRect(0, 0, W, H);
    if (art.complete && art.naturalWidth) c.drawImage(art, 0, 0, W, H);
    if (!w || !z) return;
    const screenAge = Math.min(0.06, (now - received) / 1000);
    const blend = 1 - Math.pow(0.04, Math.min(0.035, screenAge + 0.012));
    const next = new Map<string, { x: number; y: number }>();
    const smooth = (key: string, x: number, y: number) => {
      const p = positions.get(key) ?? { x, y };
      const v =
        Math.hypot(x - p.x, y - p.y) > 185
          ? { x, y }
          : { x: p.x + (x - p.x) * blend, y: p.y + (y - p.y) * blend };
      next.set(key, v);
      return v;
    };
    const viewScale = Math.min(735 / z.bounds.x, 395 / z.bounds.y);
    c.save();
    c.translate(W / 2, H / 2);
    c.scale(viewScale, viewScale);
    for (let i = 0; i < 32; i++) {
      const x = Math.sin(i * 31.32) * (z.bounds.x + 44),
        y = Math.cos(i * 17.72 + ambient * 0.17) * (z.bounds.y + 30);
      oval(
        c,
        x,
        y,
        1.1 + (i % 3) * 0.45,
        1.1 + (i % 3) * 0.45,
        i % 3 === 0 ? "#ffcf9d80" : "#cdb3ef60",
      );
    }
    if (z.event === 1) {
      c.fillStyle = "#0b0a1355";
      c.fillRect(-800, -480, 1600, 960);
    }
    if (z.event === 0) {
      c.fillStyle = "#671c2e50";
      c.fillRect(-800, -480, 1600, 960);
    }
    if (["battle", "boss", "countdown", "result"].includes(z.stage)) {
      for (const o of obstacles(z, t)) {
        if (map === 2 && mushroom.naturalWidth) {
          const f = o.x < 0 ? 1 : -1;
          c.save();
          c.translate(o.x, o.y);
          oval(c, 0, 8, o.r * 1.05, o.r * 0.86, "#17132978");
          c.rotate(Math.sin(o.x) * 0.32);
          c.scale(f, 1);
          c.drawImage(
            mushroom,
            -o.r * 1.08,
            -o.r * 1.17,
            o.r * 2.16,
            o.r * 2.04,
          );
          c.restore();
          continue;
        }
        const accent = maps[map].color;
        oval(c, o.x + 3, o.y + 8, o.r * 1.08, o.r * 0.89, "#171329a0");
        oval(c, o.x, o.y, o.r, o.r * 0.75, "#242438");
        for (let index = 0; index < 6; index++) {
          const a = index * 1.08 + o.x;
          const x = o.x + Math.cos(a) * o.r * 0.57,
            y = o.y + Math.sin(a) * o.r * 0.39;
          if (map === 2 || map === 1) {
            box(c, x - 5, y - 16, 10, 20, 4, "#e1ad9766");
            oval(c, x, y - 15, 14 + (index % 3) * 3, 7 + (index % 4), accent);
            oval(c, x - 4, y - 18, 4, 2, "#fffcdfa0");
          } else {
            polygon(
              c,
              [
                [x - 14, y + 9],
                [x - 19, y - 10],
                [x - 2, y - 23],
                [x + 15, y - 17],
                [x + 18, y + 3],
              ],
              accent + "a0",
            );
            polygon(
              c,
              [
                [x - 14, y + 9],
                [x - 2, y - 23],
                [x + 3, y + 5],
              ],
              "#242738aa",
            );
          }
        }
      }
    }
    for (const e of z.enemies) {
      if (e.windup === undefined || !e.target || e.hp <= 0) continue;
      if (e.pattern === 1) {
        const a = Math.atan2(e.target.y - e.y, e.target.x - e.x),
          d = Math.min(171, Math.hypot(e.target.x - e.x, e.target.y - e.y));
        c.lineWidth = 37;
        c.strokeStyle = "#ff715e55";
        c.lineCap = "round";
        c.beginPath();
        c.moveTo(e.x, e.y);
        c.lineTo(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d);
        c.stroke();
        c.setLineDash([8, 6]);
        c.lineWidth = 3;
        c.strokeStyle = "#ffbd8a";
        c.stroke();
        c.setLineDash([]);
      } else if (e.pattern === 3) {
        const r = 50 + 20 * Math.max(0, 1 - (e.windup - t) / 0.7);
        ring(c, e.x, e.y, r, "#dfa1ff", 3);
      }
    }
    for (const h of z.hazards) {
      const warning = t < h.warn;
      oval(c, h.x, h.y, h.r, h.r, warning ? "#e84c6540" : "#fb6c4155");
      c.setLineDash(warning ? [7, 5] : []);
      ring(c, h.x, h.y, h.r, warning ? "#ff788e" : "#ffb17b", 3);
      c.setLineDash([]);
      if (warning)
        ring(
          c,
          h.x,
          h.y,
          h.r - 6,
          "#ffc2ac",
          2,
          Math.PI * 2 * Math.min(1, 1 - (h.warn - t) / 0.7),
        );
    }
    for (const item of z.loot) {
      const x = item.x,
        y = item.y - 10 + Math.sin(ambient * 4 + item.x) * 5;
      oval(c, x, item.y + 5, 17, 8, "#17142988");
      const tint = [
        "#6ce8b1",
        "#6ce8b1",
        "#bda7ff",
        "#ffd38a",
        "#9beaff",
        "#ff917b",
        "#ffd38a",
      ][item.kind];
      box(c, x - 14, y - 13, 28, 24, 5, "#242234");
      ring(c, x, y, 19, tint, 1.5);
      if (item.kind < 2) {
        box(c, x - 8, y - 3, 16, 6, 2, tint);
        box(c, x - 3, y - 8, 6, 16, 2, tint);
      } else
        polygon(
          c,
          [
            [x, y - 9],
            [x + 8, y],
            [x, y + 9],
            [x - 8, y],
          ],
          tint,
        );
    }
    const captions: (() => void)[] = [];
    const actors = [
      ...z.enemies.map((e) => ({
        y: e.y,
        paint: () => {
          const { x, y } = smooth("e" + e.id, e.x, e.y);
          const bob = Math.sin(t * (e.kind === 1 ? 18 : 8) + e.id * 2) * 3;
          const sprite = sprites[e.kind];
          c.save();
          c.translate(x, y + bob);
          c.scale(Math.cos(e.angle) < 0 ? -1 : 1, 1);
          if (e.hp <= 0) c.globalAlpha = 0.34;
          if (prefs.flash && t - e.hit < 0.1) c.filter = "brightness(1.6)";
          c.drawImage(sprite, -105, -113);
          c.restore();
          if (e.kind !== 8 && e.hp < e.max && e.hp > 0 && t - e.hit < 1.4) {
            const top = y - dimensions[e.kind][1] * 1.7 - 10;
            box(c, x - 14, top, 28, 4, 2, "#272234");
            box(c, x - 14, top, (28 * e.hp) / e.max, 4, 2, "#ffc785");
          }
          if (e.windup !== undefined)
            label(c, "!", x, y - dimensions[e.kind][1] * 2 - 9, "#ffb36c", 27);
          if (e.kind === 7 && z.wave === 5)
            label(c, names[7], x, y - 68, "#ecbafa", 13);
        },
      })),
      ...w.players.map((p) => ({
        y: p.y,
        paint: () => {
          const s = z.party[p.id];
          if (!p.alive && s.down <= t) return;
          const { x, y } = smooth("p" + p.id, p.x, p.y);
          const tint = colors[p.id % colors.length];
          const active = Math.hypot(p.vx, p.vy) > 7 && z.stage === "battle";
          const bob =
            Math.sin((active ? t * 14 : ambient * 3) + p.id) * (active ? 4 : 2);
          oval(c, x, y + 11, 26, 14, "#141220a0");
          ring(c, x, y + 4, 23, p.alive ? tint : "#ff8097", p.alive ? 3 : 2);
          if (p.dash > 0) {
            for (let i = 3; i >= 1; i--)
              oval(
                c,
                x - p.fx * i * 15,
                y - p.fy * i * 15,
                15 - i * 2,
                8 - i,
                tint + "55",
              );
          }
          captions.push(() => {
            if (!p.alive) {
              ring(c, x, y, 53, "#ff8d9d80", 2);
              ring(c, x, y, 52, "#88f2bc", 5, (Math.PI * 2 * s.revive) / 3);
              label(
                c,
                "SOS · " + Math.ceil(s.down - t),
                x,
                y - 32,
                "#ff9eae",
                21,
              );
            } else {
              label(c, p.name, x, y - 47, "#fff7e7");
              box(c, x - 25, y - 41, 50, 5, 2, "#181723");
              box(
                c,
                x - 25,
                y - 41,
                (50 * s.hp) / s.max,
                5,
                2,
                s.hp < 30 ? "#ff627e" : tint,
              );
            }
          });
          c.save();
          c.translate(x, y);
          c.rotate(p.alive ? (active ? p.vx * 0.00038 : 0) : 1.2);
          if (prefs.flash && p.alive && t - p.hit < 0.14)
            c.filter = "brightness(1.6)";
          if (avatar.complete && avatar.naturalWidth)
            c.drawImage(
              avatar,
              (active ? Math.floor(t * 11) % 4 : 0) * 128,
              ((p.avatar ?? p.id) % 10) * 128,
              128,
              128,
              -33,
              -48 + bob,
              66,
              66,
            );
          if (p.alive) {
            c.rotate(s.aim);
            const gun = weapons[s.weapon];
            box(c, 12, -5, s.weapon === 3 ? 31 : 22, 10, 4, "#242136");
            box(c, 17, -5, s.weapon === 3 ? 24 : 15, 7, 3, gun.color);
          }
          c.restore();
        },
      })),
    ];
    actors.sort((a, b) => a.y - b.y).forEach((actor) => actor.paint());
    for (const b of z.bolts) {
      const { from, to } = b;
      c.strokeStyle = b.color;
      c.lineWidth = 2.5;
      c.globalAlpha = Math.max(0, Math.min(0.88, (b.until - t) * 11));
      c.beginPath();
      c.moveTo(from.x, from.y);
      c.lineTo(to.x, to.y);
      c.stroke();
      oval(c, to.x, to.y, 6, 6, b.color);
      for (let i = 0; i < 4; i++)
        oval(
          c,
          to.x + Math.sin(i * 17 + b.until) * 15,
          to.y + Math.cos(i * 9 + b.until) * 13,
          2,
          2,
          b.color,
        );
      c.globalAlpha = 1;
    }
    for (const caption of captions) caption();
    c.restore();
    positions = next;
  }
  frame = requestAnimationFrame(draw);
  return {
    snapshot(world: World) {
      if (world.roundKey !== lastRound || (snapshot && world.t < snapshot.t))
        positions.clear();
      lastRound = world.roundKey;
      snapshot = world;
      received = performance.now();
    },
    destroy() {
      cancelAnimationFrame(frame);
    },
  };
}
