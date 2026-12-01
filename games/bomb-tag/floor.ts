import type Phaser from "phaser";
import { tagRules } from "./index";

const rim = 23;
export const floorWidth = 2 * (tagRules.x + rim);
export const floorHeight = 2 * (tagRules.y + rim);

export function createTagFloor(textures: Phaser.Textures.TextureManager) {
  const key = "tag-metal-floor";
  if (textures.exists(key)) return key;
  const texture = textures.createCanvas(key, floorWidth, floorHeight)!;
  const ctx = texture.getContext(),
    w = floorWidth,
    h = floorHeight;
  function panel(
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    color: string | CanvasGradient,
  ) {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = color;
    ctx.fill();
  }
  function stroke(color: string, width: number) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  const alloy = ctx.createLinearGradient(0, 0, 0, h);
  alloy.addColorStop(0, "#57727d");
  alloy.addColorStop(0.15, "#2e464f");
  alloy.addColorStop(0.88, "#202d3d");
  alloy.addColorStop(1, "#405869");
  panel(0, 8, w, h - 8, 43, "#080d1b");
  panel(0, 1, w, h - 12, 41, alloy);
  stroke("#91b5ba50", 2);
  panel(13, 12, w - 26, h - 30, 32, "#101b29");
  stroke("#101720", 3);

  const light = ctx.createRadialGradient(
    w * 0.43,
    h * 0.35,
    30,
    w * 0.47,
    h * 0.45,
    w * 0.58,
  );
  light.addColorStop(0, "#3c6870");
  light.addColorStop(0.55, "#294954");
  light.addColorStop(1, "#1d2e3f");
  panel(rim, rim, w - rim * 2, h - rim * 2, 28, light);
  ctx.save();
  ctx.clip();
  for (let y = 28, row = 0; y < h; y += 90, row++) {
    for (let x = row % 2 ? -42 : 26, col = 0; x < w; x += 146, col++) {
      const tone = (col * 5 + row * 3) % 7;
      panel(x + 2, y + 3, 142, 86, 7, "#111d2d83");
      panel(
        x + 2,
        y,
        141,
        84,
        6,
        tone < 2 ? "#b4eee51a" : tone === 5 ? "#08182d21" : "#749ba31b",
      );
      ctx.beginPath();
      ctx.moveTo(x + 12, y + 2);
      ctx.lineTo(x + 132, y + 2);
      stroke("#b6e5e524", 2);
      for (const dx of [10, 133]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + 74, 2.3, 0, Math.PI * 2);
        ctx.fillStyle = "#0819267a";
        ctx.fill();
      }
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(rim, rim, w - rim * 2, h - rim * 2, 28);
  stroke("#0b1b2b", 7);
  ctx.beginPath();
  ctx.roundRect(17, 17, w - 34, h - 34, 32);
  stroke("#58d6ca80", 3);

  for (const y of [18, h - 18]) {
    for (let i = 0; i < 10; i++) {
      const x = w / 2 + (i - 4.5) * 53;
      panel(x - 15, y - 4, 30, 8, 4, "#112536");
      panel(
        x - 11,
        y - 2,
        22,
        4,
        2,
        i === 0 || i === 9 ? "#ffb36a" : "#7effe3",
      );
    }
  }
  for (const x of [54, w - 150])
    for (const y of [51, h - 78]) {
      ctx.save();
      panel(x, y, 96, 27, 6, "#172635");
      ctx.clip();
      for (let i = -1; i < 8; i++) {
        const s = x + i * 17;
        ctx.beginPath();
        ctx.moveTo(s, y + 27);
        ctx.lineTo(s + 12, y + 27);
        ctx.lineTo(s + 29, y);
        ctx.lineTo(s + 17, y);
        ctx.closePath();
        ctx.fillStyle = "#e5af605c";
        ctx.fill();
      }
      ctx.restore();
    }

  ctx.save();
  ctx.translate(w / 2, h / 2);
  for (const radius of [92, 109]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    stroke(radius === 92 ? "#c0eae82c" : "#c0eae84c", 3);
  }
  ctx.beginPath();
  ctx.moveTo(-18, -57);
  ctx.lineTo(45, -57);
  ctx.lineTo(15, -10);
  ctx.lineTo(52, -10);
  ctx.lineTo(-29, 65);
  ctx.lineTo(-9, 13);
  ctx.lineTo(-47, 13);
  ctx.closePath();
  ctx.fillStyle = "#bcecf447";
  ctx.fill();
  ctx.restore();
  texture.refresh();
  return key;
}
