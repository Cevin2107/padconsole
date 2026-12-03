import type { World } from "../../packages/shared/model";
import { colors } from "../../packages/shared/model";
import { effect } from "../../packages/shared/audio";
import { parkTraffic, slabs } from "./index";
import { parkCameraTarget, type ParkLevel, type ParkWorldId, type Platform } from "./levels";
import { drawTown } from "./town-art";
import { drawCity } from "./city-art";

export function drawMeadow(g: CanvasRenderingContext2D, time: number, level: ParkLevel) {
  const fill = (x: number, y: number, w: number, h: number, radius: number, color: string) => {
    g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, radius); g.fill();
  };
  const ellipse = (x: number, y: number, w: number, h: number, color: string) => {
    g.fillStyle = color; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill();
  };
  const sky = g.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, "#90d7eb"); sky.addColorStop(1, "#e8f5db");
  g.fillStyle = sky; g.fillRect(0, 0, 1600, 900);
  ellipse(1275, 185, 94, 94, "#fff1b99c");
  ellipse(1275, 185, 70, 70, "#fff2bb");
  for (let i = 0; i < 8; i++) {
    const x = ((i * 245 + time * (5 + i % 3)) % 1860) - 130, y = 110 + (i * 63) % 235;
    ellipse(x, y, 75, 21, "#ffffffb0");
    ellipse(x + 12, y - 17, 37, 26, "#ffffffb0");
    ellipse(x - 17, y - 7, 28, 26, "#ecfcffc0");
  }
  for (let i = 0; i < 13; i++) {
    const x = i * 168 - 160, y = 558 + Math.sin(i * 2.7) * 45;
    g.fillStyle = i % 2 ? "#a5d5bd" : "#b5ddc6";
    g.beginPath(); g.moveTo(x - 238, y + 155);
    g.bezierCurveTo(x - 146, y + 27, x - 82, y - 128, x + 31, y - 122);
    g.bezierCurveTo(x + 121, y - 120, x + 145, y + 10, x + 238, y + 155);
    g.closePath(); g.fill();
  }
  for (const [x, y] of [[250, 608], [1260, 589]]) {
    ellipse(x, y + 5, 139, 16, "#77a99a42");
    fill(x - 65, y - 72, 130, 72, 11, "#f2d9ad");
    fill(x - 64, y - 18, 128, 9, 3, "#d1b18a");
    g.fillStyle = "#c29282"; g.beginPath(); g.moveTo(x - 81, y - 63);
    g.quadraticCurveTo(x - 49, y - 95, x - 23, y - 137);
    g.quadraticCurveTo(x + 21, y - 120, x + 80, y - 64); g.closePath(); g.fill();
    fill(x + 29, y - 27, 24, 27, 5, "#89b1a7");
    fill(x - 39, y - 48, 37, 23, 5, "#9dc9bf");
    fill(x - 23, y - 47, 3, 22, 1, "#f8e5bf");
    fill(x - 40, y - 38, 38, 3, 1, "#f8e5bf");
    for (let i = 0; i < 6; i++) {
      const px = x + 54 + i * 23;
      fill(px, y - 18, 8, 28, 3, "#d8c7a7");
      if (i < 5) fill(px, y - 9, 24, 5, 2, "#d8c7a7");
    }
  }
  for (let i = 0; i < 17; i++) {
    const x = 100 * i, y = 630 + Math.cos(i * 1.8) * 34, width = 24 + i % 5 * 8;
    fill(x - 5, y - 33, 11, 89, 4, "#88b495");
    ellipse(x, y - 58, width, width * 1.25, i % 2 ? "#80bb99" : "#98c7a5");
    ellipse(x - 11, y - 71, width * .65, width * .78, "#aad2a7");
  }
  g.fillStyle = "#48a9b7"; g.fillRect(0, 833, 1600, 67);
  for (let i = 0; i < 42; i++) {
    const x = (i * 53 + time * 24) % 1650;
    ellipse(x, 840 + i % 6 * 11, 14 + i % 4 * 5, 2, "#b7ead587");
  }
  for (const floor of level.platforms) drawPlatform(g, floor, time);
}

export function drawParkWorld(g: CanvasRenderingContext2D, time: number, level: ParkLevel, world: ParkWorldId, camera = 0) {
  if (world === "meadow") return drawMeadow(g, time, level);
  if (world === "town") drawTown(g, time);
  else drawCity(g, time, camera);
  g.save();
  g.translate(-camera, 0);
  for (const platform of level.platforms) drawPlatform(g, platform, time, world);
  g.restore();
}

function drawPlatform(g: CanvasRenderingContext2D, f: Platform, time: number, world: ParkWorldId = "meadow") {
  const box = (x: number, y: number, w: number, h: number, radius: number, color: string) => {
    g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, radius); g.fill();
  };
  if (f.disabled) {
    g.save(); g.setLineDash([10, 8]); g.strokeStyle = "#47556c99";
    g.lineWidth = 4; g.strokeRect(f.x, f.y, f.w, Math.min(25, f.h)); g.restore();
    return;
  }
  if (world === "city") {
    const lift = f.rise || f.travel;
    if (f.rise) {
      box(f.x + 8, f.y + f.h, 9, f.rise, 3, "#4d637d7a");
      box(f.x + f.w - 18, f.y + f.h, 9, f.rise, 3, "#4d637d7a");
    }
    box(f.x + 7, f.y + 8, f.w, f.h, 8, "#4f62769b");
    box(f.x, f.y, f.w, f.h, 7, lift ? "#e6b06e" : "#7087a1");
    box(f.x, f.y - 4, f.w, 9, 4, lift ? "#ffe0a3" : "#d4e0df");
    for (let x = 10; x < f.w - 12; x += 30) box(f.x + x, f.y + 11, 15, 4, 2, lift ? "#9c6c4e" : "#b5c9cc");
    return;
  }
  if (world === "town") {
    box(f.x + 7, f.y + 9, f.w, f.h, 9, "#523d5260");
    box(f.x, f.y, f.w, f.h, 8, f.travel || f.signal ? "#a97a56" : f.h > 60 ? "#c48d82" : "#9d6b75");
    box(f.x, f.y - 3, f.w, 11, 5, f.travel || f.signal ? "#e7bc80" : "#e4ad9c");
    for (let row = f.h > 60 ? 3 : 1; row >= 0; row--) for (let x = 6 + row % 2 * 12; x < f.w - 12; x += f.h > 60 ? 51 : 21) {
      box(f.x + x, f.y + 5 + row * (f.h > 60 ? 31 : 7), Math.min(f.h > 60 ? 44 : 16, f.w - x - 3), f.h > 60 ? 20 : 5, 3,
        f.travel || f.signal ? "#bd9369" : row % 2 ? "#c58e88" : "#e1aa9b");
    }
    return;
  }
  box(f.x + 6, f.y + 11, f.w, f.h, 14, "#53635155");
  box(f.x, f.y, f.w, f.h, 13, f.h < 50 ? "#b26f46" : "#a66f56");
  box(f.x, f.y - 3, f.w, 17, 7, f.travel ? "#ffe095" : "#87c983");
  box(f.x + 5, f.y - 4, f.w - 10, 6, 3, f.travel ? "#fff3bf" : "#d6ee9a");
  for (let i = 12; i < f.w - 15; i += f.h > 50 ? 35 : 24) {
    box(f.x + i, f.y + 17, f.h > 50 ? 8 + i % 11 : 2, f.h > 50 ? 7 + i % 4 : 6, 2, f.h > 50 ? "#d19771" : "#804e42");
    if (f.h < 50 || i % 3 === 0) continue;
    const wave = Math.sin(time * 2 + i) * 3;
    g.strokeStyle = "#549e65"; g.lineWidth = 2; g.beginPath(); g.moveTo(f.x + i, f.y); g.lineTo(f.x + i + wave, f.y - 9); g.stroke();
    if (i % 2) box(f.x + i - 3 + wave, f.y - 14, 8, 7, 3, i % 4 === 1 ? "#ffe19b" : "#f99faa");
  }
  if (f.h > 50) {
    for (let i = 34; i < f.w - 26; i += 75) {
      const y = f.y + 48 + i % 37;
      box(f.x + i + 3, y + 4, 20 + i % 10, 13, 6, "#7f544950");
      box(f.x + i, y, 20 + i % 10, 11, 5, "#c99378");
    }
    box(f.x + 8, f.y + f.h - 18, f.w - 16, 9, 5, "#81514655");
  }
}

export function createParkRenderer(parent: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 1600; canvas.height = 900; canvas.className = "park-canvas";
  canvas.setAttribute("aria-label", "Sân chơi Animal Park");
  parent.append(canvas);
  const g = canvas.getContext("2d")!;
  const art = new Image(); art.src = "/art/wrestlers.png";
  let world: World | undefined, previous: World | undefined, arrival = 0, event = -1, frame = 0;
  const box = (x: number, y: number, w: number, h: number, radius: number, color: string) => {
    g.fillStyle = color; g.beginPath(); g.roundRect(x, y, w, h, radius); g.fill();
  };
  const text = (value: string, x: number, y: number, size: number, color = "#344054") => {
    g.font = "800 " + size + "px system-ui"; g.textAlign = "center";
    g.fillStyle = color; g.fillText(value, x, y);
  };
  const positions = new Map<number, { x: number; y: number }>();
  let camera = 0, stage = "";
  function paint(now: number) {
    frame = requestAnimationFrame(paint);
    const w = world, s = w?.park;
    if (!w || !s) return;
    const time = now / 1000;
    const stageKey = s.world + ":" + s.index + ":" + s.tries;
    if (stage !== stageKey) { stage = stageKey; camera = 0; }
    const target = parkCameraTarget(s.level.width ?? 1600, w.players);
    camera += (target - camera) * .085;
    canvas.dataset.cameraX = String(Math.round(camera));
    drawParkWorld(g, time, { ...s.level, platforms: slabs(s, w.t) }, s.world, camera);
    g.save();
    g.translate(-camera, 0);
    const [x, floor] = s.level.exit;
    box(x - 54, floor - 133, 108, 138, 23, "#496b63");
    box(x - 48, floor - 137, 96, 136, 21, "#d6a56d");
    box(x - 41, floor - 126, 82, 126, 18, s.door ? "#ffe69a" : "#325d60");
    if (!s.door) {
      box(x - 13, floor - 71, 26, 25, 6, "#f0c575");
      box(x - 4, floor - 65, 8, 13, 3, "#416164");
    }
    text(s.door ? w.players.filter(p => s.runners[p.id].inDoor).length + "/" + w.players.length : "LỐI RA", x, floor - 153, 22);
    const plate = s.level.plate;
    if (plate) {
      box(plate.x, plate.y - (s.onPlate ? 6 : 12), plate.w, 12, 6, s.gateOpen ? "#4b976d" : "#e27a72");
      text(s.onPlate + "/" + plate.need, plate.x + plate.w / 2, plate.y - 20, 21);
      if (!s.gateOpen) {
        box(plate.gate - 9, 480, 18, plate.y - 480, 7, "#4d8177");
        for (let y = 500; y < plate.y; y += 30) box(plate.gate - 14, y, 28, 7, 2, "#a1d1a1");
      }
    }
    if (s.level.box?.dock !== undefined) {
      const { dock, y } = s.level.box;
      box(dock - 39, y - 7, 78, 9, 3, Math.abs(s.boxX! - dock) <= 25 ? "#78c083" : "#efc169");
    }
    if (s.boxX !== undefined && s.boxY !== undefined) {
      box(s.boxX - 36, s.boxY - 61, 72, 61, 10, "#a46c47");
      box(s.boxX - 31, s.boxY - 58, 62, 46, 7, "#dda976");
      text("↔ " + s.level.box!.need, s.boxX, s.boxY - 31, 21);
    }
    for (const pad of s.level.switches ?? []) {
      const active = s.signals[pad.id], y = pad.y - (active ? 5 : 11);
      box(pad.x, y, pad.width, 13, 5, active ? "#589b75" : "#617e9a");
      box(pad.x + 7, y + 2, pad.width - 14, 3, 1, active ? "#bce49e" : "#c4e4ec");
      text(pad.id + " · " + (s.padLoads[pad.id] ?? 0) + "/" + pad.need, pad.x + pad.width / 2, y - 8, 19);
    }
    for (const cargo of s.level.cargo ?? []) {
      const x = s.cargo[cargo.id], y = cargo.y;
      box(x - 37, y - 61, 75, 61, 7, "#8a5f48");
      box(x - 32, y - 55, 65, 48, 5, "#d5a678");
      box(x - 31, y - 55, 8, 49, 3, "#9c6a50");
      box(x + 22, y - 55, 8, 49, 3, "#9c6a50");
      text(cargo.id + " " + cargo.need, x, y - 24, 22);
    }
    for (const gate of s.level.gates ?? []) {
      const open = gate.signals.some(id => s.signals[id]);
      const bottom = open ? gate.top + 34 : gate.bottom;
      box(gate.x - 14, gate.top, 28, bottom - gate.top, 6, "#725a77");
      for (let y = gate.top + 13; y < bottom - 4; y += 24) box(gate.x - 16, y, 32, 5, 3, "#dca6a9");
      text(gate.signals.join("/"), gate.x, gate.top - 10, 18);
    }
    for (const [i, floor] of slabs(s, w.t).entries()) {
      if (!floor.riders) continue;
      const count = s.liftLoads[i] ?? 0;
      const required = typeof floor.riders === "number" ? floor.riders : w.players.length;
      const status = (s.liftClock[i] ?? 0) > 0 ? "ĐANG CHẠY" : count === required ? "SẴN SÀNG" : "CHỜ ĐỦ NGƯỜI";
      text(status + " · " + count + "/" + required, floor.x + floor.w / 2, floor.y + 50, 18);
    }
    for (const car of parkTraffic(s, w.t)) {
      box(car.at - 53, car.y - 37, 106, 30, 11, car.safe ? "#829ab5" : "#d98477");
      box(car.at - 26, car.y - 49, 58, 22, 7, "#b3c9cf");
      box(car.at - 38, car.y - 13, 20, 14, 7, "#364957");
      box(car.at + 19, car.y - 13, 20, 14, 7, "#364957");
      box(car.x - 11, car.y - 124, 24, 57, 8, "#566a7d");
      box(car.x - 6, car.y - 117, 14, 15, 6, car.safe ? "#f9b568" : "#dc756d");
      box(car.x - 6, car.y - 94, 14, 15, 6, car.safe ? "#86e1a1" : "#6d8f89");
    }
    const blend = Math.min(1, (now - arrival) / 35);
    for (const p of w.players) {
      const old = previous?.park?.entered === s.entered ? previous.players.find(q => q.id === p.id) : p;
      positions.set(p.id, { x: (old?.x ?? p.x) + (p.x - (old?.x ?? p.x)) * blend, y: (old?.y ?? p.y) + (p.y - (old?.y ?? p.y)) * blend });
    }
    for (const p of w.players) {
      const { x, y } = positions.get(p.id)!;
      const runner = s.runners[p.id], landed = runner.support !== -1, stepping = Math.abs(p.vx) > 20;
      const tile = !landed ? 4 : stepping ? 2 + Math.floor(time * 12) % 2 : Math.floor(time * 2) % 2;
      box(x - 20, y - 5, 40, 8, 4, "#456e6240");
      g.save(); g.translate(x, y); g.scale(p.fx < 0 ? -1 : 1, 1);
      if (art.complete && art.naturalWidth) g.drawImage(art, tile * 128, ((p.avatar ?? p.id) % 10) * 128, 128, 128, -33, -57, 66, 66);
      g.restore();
      box(x - 13, y - 8, 26, 4, 2, colors[p.id]);
      if (!w.players.some(q => q.id !== p.id && s.runners[q.id].support === p.id)) {
        const crowded = w.players.some(q => q.id !== p.id && Math.abs(q.x - p.x) < 61 && Math.abs(q.y - p.y) < 20);
        text(w.t - runner.ping < 1.55 ? "Chờ mình!" : crowded ? "P" + (p.id + 1) : p.name.slice(0, 12), x, y - 63, 17);
      }
    }
    if (s.level.rope && w.players.length > 1) {
      g.save();
      g.lineCap = "round";
      for (let i = 1; i < w.players.length; i++) {
        const a = positions.get(w.players[i - 1].id)!, b = positions.get(w.players[i].id)!;
        const tension = Math.hypot(b.x - a.x, b.y - a.y) / s.level.rope;
        const sag = Math.max(0, 1 - tension) * 42;
        g.beginPath();
        g.moveTo(a.x, a.y - 18);
        g.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 18 + sag, b.x, b.y - 18);
        g.strokeStyle = "#472d32";
        g.lineWidth = 10;
        g.stroke();
        g.strokeStyle = tension > .92 ? "#ff8a60" : "#ffd46b";
        g.lineWidth = 6;
        g.stroke();
      }
      for (const { x, y } of w.players.map(p => positions.get(p.id)!)) {
        box(x - 6, y - 24, 12, 12, 6, "#472d32");
        box(x - 3, y - 21, 6, 6, 3, "#ffe8a3");
      }
      g.restore();
    }
    for (const [i, key] of s.keys.entries()) {
      const who = key.owner === undefined ? undefined : positions.get(key.owner);
      g.save(); g.translate(who?.x ?? key.x, (who ? who.y - 77 - i * 17 : key.y) + Math.sin(time * 4 + i) * 4);
      g.rotate(Math.sin(time * 3) * .26);
      g.strokeStyle = "#a7783a"; g.lineWidth = 10; g.beginPath(); g.arc(-9, 0, 9, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "#ffe474"; g.lineWidth = 6; g.stroke();
      box(0, -3, 26, 7, 3, "#ffe474"); box(15, -3, 6, 13, 2, "#ffd55f");
      g.restore();
    }
    g.restore();
    if (s.event && s.event.at !== event) {
      event = s.event.at; effect({ jump: 405, key: 810, clear: 930, retry: 180, gate: 540 }[s.event.kind]);
    }
    if (s.transition?.kind === "clear") for (let i = 0; i < 28; i++) {
      const age = 4 - (s.transition.until - w.t);
      box((i * 193) % 1540 + 20, (i * 29 + age * 130) % 870, 9, 13, 2, colors[i % colors.length]);
    }
  }
  frame = requestAnimationFrame(paint);
  return { snapshot(next: World) { previous = world; world = next; arrival = performance.now(); }, destroy() { cancelAnimationFrame(frame); canvas.remove(); } };
}

