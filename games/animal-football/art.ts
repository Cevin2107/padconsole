import type Phaser from "phaser";
import type { FootballState } from "./index";
import { stadium } from "./config";
export const viewX = 960,
  viewY = 578;
export function stadiumArt(
  textures: Phaser.Textures.TextureManager,
  f: FootballState,
) {
  const venue = stadium(f.setup.stadium),
    key = "football-" + venue.id + "-" + f.x;
  const tex = textures.createCanvas(key, 1920, 1080)!;
  const ctx = tex.getContext();
  paintStadium(ctx, venue.id, f.x, f.y);
  tex.refresh();
  return key;
}
export function paintStadium(
  ctx: CanvasRenderingContext2D,
  id: string,
  fieldX: number,
  fieldY: number,
) {
  const venue = stadium(id);
  const rect = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  function oval(x: number, y: number, w: number, h: number, color: string) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const left = viewX - fieldX,
    top = viewY - fieldY,
    wide = fieldX * 2,
    high = fieldY * 2;
  rect(0, 0, 1920, 1080, venue.land);
  for (let row = 0; row < 10; row++)
    for (let col = 0; col < 32; col++) {
      const x = col * 61 + 12,
        y = row * 123 + 10;
      if (
        x > left - 60 &&
        x < left + wide + 60 &&
        y > top - 18 &&
        y < top + high + 18
      )
        continue;
      if (venue.id === "rooftop-arena" || venue.id === "neon-league") {
        rect(x + 9, y + 8, 47, 58, "#152437");
        rect(x, y, 45, 55, "#456581");
        for (let i = 0; i < 3; i++)
          rect(x + 7, y + 9 + i * 13, 30, 4, i % 2 ? venue.trim : "#83a8b0");
      } else {
        oval(x + 12, y + 13, 26, 13, "#153b4249");
        oval(
          x,
          y,
          25,
          21,
          venue.id === "snowy-stadium"
            ? "#d3f0ed"
            : venue.id === "candy-stadium"
              ? col % 2
                ? "#e4a2b9"
                : "#c995ba"
              : venue.id === "beach-arena"
                ? "#529271"
                : "#417b59",
        );
        oval(
          x - 5,
          y - 6,
          16,
          12,
          venue.id === "snowy-stadium" ? "#f3fff6" : venue.trim + "a0",
        );
      }
    }
  rect(left - 43, top - 56, wide + 86, high + 114, "#1b2e3a98");
  for (const y of [top - 58, top + high + 13]) {
    rect(left - 28, y, wide + 56, 51, "#263c50");
    for (let row = 0; row < 3; row++) {
      rect(
        left - 25,
        y + 4 + row * 13,
        wide + 50,
        11,
        row % 2 ? "#59748b" : "#4c6377",
      );
      for (let col = 0; col < Math.floor(wide / 18); col++) {
        if (col % 17 === 0) continue;
        const px = left + col * 18 + 7,
          py = y + 8 + row * 13,
          coat = ["#6aaedf", "#f19e98", "#ead68f", "#a2c494"][
            (row * 3 + col * 5) % 4
          ];
        oval(px, py, 5, 4, coat);
        oval(px - 3, py - 3, 2, 2, coat);
        oval(px + 3, py - 3, 2, 2, coat);
        rect(px - 2, py, 1, 1, "#37414a");
        rect(px + 1, py, 1, 1, "#37414a");
      }
    }
    rect(left - 28, y + 44, wide + 56, 5, venue.trim);
  }
  rect(left - 15, top - 12, wide + 30, high + 24, venue.trim);
  rect(left - 8, top - 6, wide + 16, high + 12, "#2d5e48");
  rect(left, top, wide, high, venue.grass);
  for (let col = 0; col < 12; col += 2)
    rect(left + (col * wide) / 12, top, wide / 12, high, venue.stripe);
  let seed = 235;
  for (let i = 0; i < 6300; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = left + ((seed % 10000) / 10000) * wide;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const y = top + ((seed % 10000) / 10000) * high;
    rect(x, y, 3, 1, i % 2 ? "#e2f6b82e" : "#18382e24");
  }
  const shade = ctx.createLinearGradient(left, top, left + wide, top + high);
  shade.addColorStop(0, "#ffffda2e");
  shade.addColorStop(0.6, "#ffffff00");
  shade.addColorStop(1, "#16394b40");
  ctx.fillStyle = shade;
  ctx.fillRect(left, top, wide, high);
  ctx.strokeStyle = "#fff9e5";
  ctx.lineWidth = 4;
  ctx.strokeRect(left, top, wide, high);
  ctx.beginPath();
  ctx.moveTo(viewX, top);
  ctx.lineTo(viewX, top + high);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(viewX, viewY, 76, 0, Math.PI * 2);
  ctx.stroke();
  oval(viewX, viewY, 5, 5, "#fff9e5");
  for (const side of [-1, 1]) {
    const x = viewX + side * fieldX;
    ctx.strokeRect(side < 0 ? x : x - 134, viewY - 173, 134, 346);
    ctx.strokeRect(side < 0 ? x : x - 54, viewY - 100, 54, 200);
    oval(x - side * 101, viewY, 4, 4, "#fff9e5");
  }
}
