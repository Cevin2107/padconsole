import { prefs } from "../../packages/shared/audio";
import type { Body, World } from "../../packages/shared/model";
import { symbols } from "./config";
import { paintChannel } from "./channel";
import { paintChamber, polygon } from "./chamber";
import { type Point, type Tile } from "./grid";

const width = 1600,
  height = 900;
const avatars = typeof Image === "undefined" ? undefined : new Image();
if (avatars) avatars.src = "/art/wrestlers.png";

export function makePainter(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const backdrop = document.createElement("canvas");
  backdrop.width = width;
  backdrop.height = height;
  const chamber = backdrop.getContext("2d")!;
  let lastView = "";
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  return function paint(w: World, t: number) {
    const s = w.symbol!;
    const unit = Math.min(224, 950 / s.cols, 790 / s.rows);
    const finalTiles =
      s.phase === "showdown"
        ? s.tiles.filter((tile) => tile.state === "active")
        : [];
    const finalTile = finalTiles.length
      ? {
          x:
            finalTiles.reduce((sum, tile) => sum + tile.x, 0) /
            finalTiles.length,
          y:
            finalTiles.reduce((sum, tile) => sum + tile.y, 0) /
            finalTiles.length,
        }
      : undefined;
    const zoom = finalTile
      ? Math.min(1, Math.max(0, (t - s.at) / 0.75)) * 0.17
      : 0;
    const u = unit * (1 + zoom);
    const focusX =
      s.cols / 2 +
      (finalTile ? (finalTile.x + 0.5 - s.cols / 2) * zoom * 2.5 : 0);
    const focusY =
      s.rows / 2 +
      (finalTile ? (finalTile.y + 0.5 - s.rows / 2) * zoom * 2.5 : 0);
    const quake =
      !reduced.matches && prefs.shake && s.phase === "collapse"
        ? Math.max(0, 1 - (t - s.at) * 4) * Math.sin((t - s.at) * 90) * 4
        : 0;
    const project = (x: number, y: number, z = 0) => {
      const depth = y - focusY;
      const perspective = 1 / (1 - depth * 0.11 + Math.max(0, -z) * 0.085);
      return {
        x: 800 + (x - focusX) * u * perspective,
        y: 462 + quake + (depth * 0.79 - z * 0.71) * u * perspective,
        perspective,
      };
    };
    const camera = [
      s.settings.map,
      s.cols,
      s.rows,
      Math.round(zoom * 120),
      finalTile?.x,
      finalTile?.y,
    ].join("/");
    if (camera !== lastView) {
      lastView = camera;
      paintChamber(chamber, s.settings.map, s.cols, s.rows, project);
    }
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.drawImage(backdrop, 0, 0);
    const warning =
      s.phase === "warning" || (s.phase === "showdown" && s.until - t <= 0.9);
    if (warning) {
      const alert = ctx.createRadialGradient(800, 520, 310, 800, 520, 925);
      alert.addColorStop(0, "#ff3c2200");
      alert.addColorStop(
        1,
        reduced.matches || !prefs.flash
          ? "#ff3c2240"
          : "#ff3c22" +
              Math.floor(62 + Math.sin((t - s.at) * 8) * 22)
                .toString(16)
                .padStart(2, "0"),
      );
      ctx.fillStyle = alert;
      ctx.fillRect(0, 0, width, height);
    }
    const ellipse = (
      x: number,
      y: number,
      rx: number,
      ry: number,
      fill: string,
    ) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
      ctx.fill();
    };
    const age = (at: number) => Math.max(0, t - at);

    function paintTile(tile: Tile) {
      const { x, y, state, at } = tile;
      const a = age(at);
      const z =
        state === "falling"
          ? -6.8 * a * a
          : state === "restoring"
            ? -4.5 * (1 - Math.min(1, a / 0.8)) ** 2 +
              (reduced.matches ? 0 : Math.sin((a / 0.8) * Math.PI) * 0.14)
            : state === "warning" && !reduced.matches && prefs.shake
              ? Math.sin(a * 35 + tile.id) * 0.035
              : 0;
      const border = 0.5 - s.scale * 0.491;
      const layer = (depth: number, inset = border) => [
        project(x + inset, y + inset, depth),
        project(x + 1 - inset, y + inset, depth),
        project(x + 1 - inset, y + 1 - inset, depth),
        project(x + inset, y + 1 - inset, depth),
      ];
      const top = layer(z);
      const base = layer(z - 0.29, border + 0.022 * s.scale);
      const bevel = layer(z - 0.045);
      const { color } = symbols[tile.symbol];
      const mid = project(x + 0.5, y + 0.5, z);
      const tileSize = u * mid.perspective;
      const pole = project(x + 0.5, y + 0.5, z - 0.71);
      if (s.scale > 0.35) {
        ellipse(
          pole.x,
          pole.y + 7,
          tileSize * 0.24,
          tileSize * 0.087,
          "#05090c99",
        );
        const piston = ctx.createLinearGradient(
          pole.x - tileSize * 0.09,
          0,
          pole.x + tileSize * 0.09,
          0,
        );
        piston.addColorStop(0, "#111920");
        piston.addColorStop(0.32, "#596b74");
        piston.addColorStop(0.48, "#849097");
        piston.addColorStop(0.73, "#394955");
        piston.addColorStop(1, "#171e25");
        ctx.fillStyle = piston;
        ctx.fillRect(
          pole.x - tileSize * 0.09,
          pole.y - tileSize * 0.33,
          tileSize * 0.18,
          tileSize * 0.36,
        );
      }
      ctx.lineWidth = 1;
      const front = ctx.createLinearGradient(0, top[2].y, 0, base[2].y);
      front.addColorStop(0, "#455059");
      front.addColorStop(0.22, "#303b44");
      front.addColorStop(0.43, "#121d25");
      front.addColorStop(0.52, "#35434b");
      front.addColorStop(1, "#151b24");
      polygon(ctx, [bevel[3], bevel[2], base[2], base[3]], front, "#10151b");
      polygon(
        ctx,
        [bevel[2], bevel[1], base[1], base[2]],
        "#202a33",
        "#111820",
      );
      polygon(
        ctx,
        [bevel[0], bevel[3], base[3], base[0]],
        "#33414a",
        "#111820",
      );
      polygon(ctx, [top[3], top[2], bevel[2], bevel[3]], "#7a8c94", "#26333e");
      const shrinking = s.phase === "showdown" && s.scale < 0.999;
      const metal = ctx.createLinearGradient(
        mid.x,
        top[0].y,
        mid.x,
        top[2].y + 0.01,
      );
      metal.addColorStop(0, "#677680");
      metal.addColorStop(0.19, "#46535c");
      metal.addColorStop(0.64, "#33424c");
      metal.addColorStop(1, "#58666c");
      polygon(ctx, top, metal, shrinking ? "#f2a05c" : "#18242d");
      if (s.scale <= 0.22) return;
      const inset = border + 0.074 * s.scale;
      const panel = layer(z + 0.006, inset);
      const surface = ctx.createLinearGradient(
        mid.x,
        top[0].y,
        mid.x,
        top[2].y + 0.01,
      );
      surface.addColorStop(0, state === "warning" ? "#694137" : "#314049");
      surface.addColorStop(0.45, state === "warning" ? "#3f2829" : "#202b32");
      surface.addColorStop(1, "#131d25");
      const hinted =
        s.settings.difficulty === "easy" &&
        s.target === tile.symbol &&
        (s.phase === "move" || warning);
      polygon(ctx, panel, surface, hinted ? "#b1ffbd" : "#0c161d");
      for (let row = 0; row < 7; row++) {
        const y0 = y + 0.5 + (row - 3) * 0.092 * s.scale;
        const left = project(x + inset + 0.022, y0, z + 0.007);
        const right = project(x + 1 - inset - 0.022, y0, z + 0.007);
        ctx.beginPath();
        ctx.moveTo(left.x, left.y);
        ctx.lineTo(right.x, right.y);
        ctx.strokeStyle = row % 2 === 0 ? "#91b3bf12" : "#02070b31";
        ctx.stroke();
      }
      for (const [dx, dy] of [
        [inset, inset],
        [1 - inset, inset],
        [1 - inset, 1 - inset],
        [inset, 1 - inset],
      ]) {
        const rivet = project(x + dx, y + dy, z + 0.014);
        ellipse(
          rivet.x,
          rivet.y,
          3.9 * mid.perspective,
          2.6 * mid.perspective,
          "#0a1119",
        );
        ellipse(
          rivet.x - 0.7,
          rivet.y - 0.6,
          2.4 * mid.perspective,
          1.65 * mid.perspective,
          "#93a3aa",
        );
      }
      if (state === "restoring") return;
      paintChannel(
        ctx,
        project,
        tile.symbol,
        color,
        x + 0.5,
        y + 0.5 + 0.08 * s.scale,
        z,
        s.scale,
      );
    }

    function paintPlayer(p: Body) {
      const f = s.fighters[p.id];
      const fall = p.alive ? 0 : age(p.outAt);
      if (fall > 0.85) return;
      const run = Math.min(1, Math.hypot(p.vx, p.vy) / 3.4);
      const dash = p.dash > 0;
      const wobble = reduced.matches
        ? 0
        : Math.sin(t * 22 + p.id) * (run * 3 + (warning ? 1.2 : 0));
      const foot = project(p.x, p.y, -6 * fall ** 2);
      const person = project(p.x, p.y, (dash ? 0.21 : 0) - 6 * fall ** 2);
      const size = u * person.perspective * 0.47;
      const row = (p.avatar ?? p.id) % 10;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - fall ** 2);
      ellipse(foot.x, foot.y, size * 0.35, size * 0.14, "#05080cb3");
      if (dash) {
        for (let i = 4; i >= 1; i--) {
          const ghost = project(
            p.x - p.fx * i * 0.12,
            p.y - p.fy * i * 0.12,
            0.18,
          );
          ellipse(
            ghost.x,
            ghost.y - size * 0.32,
            size * 0.23,
            size * 0.12,
            "#67e9fc" + ["00", "83", "64", "44", "24"][i],
          );
        }
      }
      if (age(f.swinging) < 0.23 && f.swinging > 0) {
        const punch = project(p.x + p.fx * 0.6, p.y + p.fy * 0.6, 0.27);
        const burst = age(f.swinging) / 0.23;
        ctx.strokeStyle = "#ffd08f";
        ctx.lineWidth = 3 * (1 - burst);
        ctx.beginPath();
        ctx.arc(punch.x, punch.y, 4 + burst * 19, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.save();
      ctx.translate(person.x, person.y - size * 0.51 + wobble);
      ctx.rotate(
        p.alive ? (f.stagger > t ? Math.sin(t * 32) * 0.24 : 0) : fall * 5,
      );
      if (avatars?.complete && avatars.naturalWidth) {
        const cell = avatars.naturalWidth / 6,
          rowHeight = avatars.naturalHeight / 10;
        const frame = dash
          ? 2
          : run > 0.28 && !reduced.matches
            ? 1 + (Math.floor(t * 12) % 2)
            : 0;
        ctx.drawImage(
          avatars,
          cell * frame,
          row * rowHeight,
          cell,
          rowHeight,
          -size / 2,
          -size / 2,
          size,
          size,
        );
      }
      ctx.restore();
      if (p.alive) {
        ctx.font =
          "650 " +
          Math.max(12, Math.min(17, Math.round(size * 0.17))) +
          "px system-ui";
        ctx.textAlign = "center";
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = "#0b121a";
        ctx.strokeText(p.name, person.x, person.y - size * 0.96, size * 0.88);
        ctx.fillStyle = "#f4fbff";
        ctx.fillText(p.name, person.x, person.y - size * 0.96, size * 0.88);
      }
      ctx.restore();
    }

    const foreground = [
      ...s.tiles
        .filter((tile) => tile.state !== "missing")
        .map((tile) => ({
          depth: tile.y,
          draw: () => paintTile(tile),
        })),
      ...w.players.map((p) => ({
        depth: p.y,
        draw: () => paintPlayer(p),
      })),
    ].sort((a, b) => a.depth - b.depth);
    foreground.forEach((item) => item.draw());
    const collapseAge = age(s.at);
    if (s.phase === "collapse" && collapseAge < 0.85) {
      for (const tile of s.tiles)
        if (tile.state === "falling" && tile.id % 2 === 0) {
          const p = project(tile.x + 0.5, tile.y + 0.5, -0.54 - collapseAge);
          ellipse(
            p.x + Math.sin(tile.id) * collapseAge * 30,
            p.y,
            7 + collapseAge * 29,
            4 + collapseAge * 16,
            "#ffae76" +
              Math.floor(47 * (1 - collapseAge))
                .toString(16)
                .padStart(2, "0"),
          );
        }
    }
  };
}
