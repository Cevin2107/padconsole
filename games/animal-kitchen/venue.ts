type Context = CanvasRenderingContext2D;
type Point = { x: number; y: number };
type Project = (x: number, y: number) => Point;

function rect(c: Context, x: number, y: number, w: number, h: number, fill: string | CanvasGradient, radius = 4) {
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fillStyle = fill;
  c.fill();
}

function oval(c: Context, x: number, y: number, rx: number, ry: number, fill: string | CanvasGradient) {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function panel(c: Context, points: Point[], fill: string | CanvasGradient, edge?: string) {
  c.beginPath();
  for (const [i, p] of points.entries()) i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (edge) {
    c.strokeStyle = edge;
    c.lineWidth = 1.3;
    c.stroke();
  }
}

function light(c: Context, x: number, y: number, radius: number, color: string) {
  const glow = c.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, color + "6a");
  glow.addColorStop(0.37, color + "21");
  glow.addColorStop(1, color + "00");
  oval(c, x, y, radius, radius, glow);
}

function plant(c: Context, x: number, y: number, size: number, variant = 0) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  oval(c, 9, 3, 34, 14, "#0b1a2b87");
  const clay = c.createLinearGradient(-15, 0, 18, 0);
  clay.addColorStop(0, "#81483c");
  clay.addColorStop(0.4, "#c17a53");
  clay.addColorStop(1, "#7c493e");
  panel(c, [{ x: -18, y: -17 }, { x: 18, y: -17 }, { x: 13, y: 1 }, { x: -13, y: 1 }], clay);
  oval(c, 0, -17, 19, 6, "#d08c58");
  oval(c, 0, -18.5, 15, 4, "#4e382c");
  rect(c, -2, -62, 4, 44, "#765239", 2);
  const shades = variant % 2 ? ["#24584d", "#43866b", "#79b581", "#a8d79a"] : ["#284d47", "#3c825d", "#6ab87b", "#98ce81"];
  for (let i = 0; i < 11; i++) {
    const phase = i * 2.4 + variant;
    const lx = Math.sin(phase) * (9 + i % 4 * 4);
    const ly = -74 + i * 3.2 + Math.cos(phase) * 7;
    const foliage = c.createLinearGradient(lx - 14, ly - 12, lx + 15, ly + 11);
    foliage.addColorStop(0, shades[2 + i % 2]);
    foliage.addColorStop(.44, shades[1]);
    foliage.addColorStop(1, shades[0]);
    oval(c, lx, ly, 11 + i % 3 * 2, 8 + i % 4, foliage);
    if (i % 3 === variant % 3) oval(c, lx + 6, ly + 2, 2.4, 2.1, variant % 2 ? "#ffd078" : "#ef9c7a");
  }
  c.restore();
}

function patioTable(c: Context, p: Point, scale: number) {
  c.save();
  c.translate(p.x, p.y);
  c.scale(scale, scale);
  oval(c, 6, 8, 38, 17, "#100f24ab");
  for (const side of [-1, 1]) {
    rect(c, side * 26 - 8, -1, 16, 16, "#564260", 3);
    oval(c, side * 26, -3, 11, 7, "#a7706b");
    rect(c, side * 30 - 2, -17, 5, 15, "#c68b78", 2);
  }
  rect(c, -3, -22, 6, 34, "#63453c", 2);
  oval(c, 0, -24, 26, 13, "#68403e");
  oval(c, 0, -28, 26, 12, "#bd825f");
  oval(c, -6, -31, 13, 5, "#e0a67e");
  for (const side of [-1, 1]) {
    oval(c, side * 11, -29, 7, 3, "#f7dec3");
    rect(c, side * 11 - 2, -36, 4, 7, "#f3e4cd", 1);
  }
  oval(c, 0, -33, 3, 4, "#edaf74");
  c.restore();
}

function raisedGarden(c: Context, project: Project, x: number, y: number, scale: number) {
  const ground = [project(x - 39, y - 30), project(x + 39, y - 30), project(x + 39, y + 30), project(x - 39, y + 30)];
  const top = ground.map(p => ({ x: p.x, y: p.y - 11 * scale }));
  panel(c, [top[1], top[2], ground[2], ground[1]], "#58453d");
  panel(c, [top[3], top[2], ground[2], ground[3]], "#74513e");
  panel(c, top, "#483831", "#ab8260");
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const sprout = project(x + (i - 1) * 20, y + (j - 1) * 17);
    const h = sprout.y - 12 * scale;
    oval(c, sprout.x - 3 * scale, h - 4 * scale, 5 * scale, 3 * scale, "#469467");
    oval(c, sprout.x + 3 * scale, h - 6 * scale, 5 * scale, 3 * scale, "#83b66e");
    if ((i + j) % 2) oval(c, sprout.x, h - 2 * scale, 3 * scale, 2.5 * scale, "#e8a16d");
  }
}

function facade(c: Context, project: Project, width: number, scale: number, garden: boolean, title: string) {
  const start = project(-15, -36), end = project(width + 15, -36);
  const wall = end.x - start.x, h = (garden ? 112 : 103) * scale;
  const y = start.y;
  const top = y - h;
  const side = project(width + 15, -82);
  panel(c, [{ x: end.x, y }, { x: side.x, y: side.y }, { x: side.x, y: side.y - h }, { x: end.x, y: top }], garden ? "#284953" : "#583945");
  const base = c.createLinearGradient(0, top, 0, y);
  base.addColorStop(0, garden ? "#375d5e" : "#724052");
  base.addColorStop(.18, garden ? "#51827a" : "#a86060");
  base.addColorStop(1, garden ? "#24434b" : "#4e3947");
  rect(c, start.x, top, wall + .5, h, base, 4 * scale);
  const widthOfBay = wall / 5;
  for (let i = 0; i < 5; i++) {
    const bx = start.x + widthOfBay * (i + .12);
    const bw = widthOfBay * .76;
    const wy = top + 23 * scale, wh = h * .63;
    if (garden) {
      const glass = c.createLinearGradient(bx, wy, bx + bw, wy + wh);
      glass.addColorStop(0, "#7ba69b");
      glass.addColorStop(.57, "#4c8e86");
      glass.addColorStop(1, "#284f59");
      rect(c, bx - 4 * scale, wy - 4 * scale, bw + 8 * scale, wh + 8 * scale, "#213f46", 1);
      rect(c, bx, wy, bw, wh, glass, 1);
      for (let j = 0; j < 3; j++) {
        const gx = bx + bw * (j + 1) / 4;
        oval(c, gx, wy + wh - 12 * scale, 12 * scale, 9 * scale, j % 2 ? "#30604e" : "#325d58");
      }
      panel(c, [{ x: bx + bw * .14, y: wy }, { x: bx + bw * .44, y: wy }, { x: bx + bw * .17, y: wy + wh }, { x: bx, y: wy + wh }], "#b0ead72d");
      rect(c, bx + bw / 2 - scale, wy, 2 * scale, wh, "#314f53", 1);
      rect(c, bx, wy + wh * .45, bw, 2 * scale, "#314f53", 1);
    } else {
      for (let row = 0; row < 5; row++)
        for (let brick = 0; brick < 6; brick++) {
          const offset = (brick + (row % 2) * .42) * widthOfBay / 6;
          rect(c, start.x + i * widthOfBay + offset, top + row * h / 5, widthOfBay / 6 - 2 * scale, 1.2 * scale, "#ecaa9a36", 0);
        }
      const glass = c.createLinearGradient(0, wy, 0, wy + wh);
      glass.addColorStop(0, "#fae3a4");
      glass.addColorStop(.65, "#b17362");
      glass.addColorStop(1, "#662f4c");
      rect(c, bx - 4 * scale, wy - 4 * scale, bw + 8 * scale, wh + 8 * scale, "#413349", 12 * scale);
      rect(c, bx, wy, bw, wh, glass, 9 * scale);
      rect(c, bx + bw / 2 - 2 * scale, wy, 4 * scale, wh, "#81534a", 1);
      rect(c, bx, wy + wh * .52, bw, 3 * scale, "#93634f", 1);
      for (const edge of [.23, .74]) {
        rect(c, bx + bw * edge - 4 * scale, wy + wh - 14 * scale, 8 * scale, 11 * scale, "#8a5145", 2);
        oval(c, bx + bw * edge, wy + wh - 16 * scale, 6 * scale, 5 * scale, "#5f794f");
      }
    }
  }
  c.beginPath();
  c.moveTo(start.x, top + 11 * scale);
  c.quadraticCurveTo(start.x + wall / 2, top + 52 * scale, end.x, top + 11 * scale);
  c.strokeStyle = "#342830";
  c.lineWidth = 2 * scale;
  c.stroke();
  for (let i = 1; i <= 12; i++) {
    const t = i / 13, lx = start.x + wall * t, ly = top + (11 + 82 * t * (1 - t)) * scale;
    const lamp = c.createRadialGradient(lx, ly + 4 * scale, 1 * scale, lx, ly + 4 * scale, 17 * scale);
    lamp.addColorStop(0, "#ffe4a270");
    lamp.addColorStop(1, "#ffe4a200");
    oval(c, lx, ly + 4 * scale, 17 * scale, 17 * scale, lamp);
    oval(c, lx, ly + 5 * scale, 3 * scale, 4 * scale, "#fff1bc");
  }
  const roof = c.createLinearGradient(0, top - 21 * scale, 0, top + 18 * scale);
  roof.addColorStop(0, garden ? "#8bc4ad" : "#b37665");
  roof.addColorStop(.63, garden ? "#476f6e" : "#713f54");
  roof.addColorStop(1, garden ? "#294852" : "#43334a");
  panel(c, [
    { x: start.x - 12 * scale, y: top + 11 * scale },
    { x: end.x + 12 * scale, y: top + 11 * scale },
    { x: end.x + 25 * scale, y: top - 17 * scale },
    { x: start.x + 2 * scale, y: top - 17 * scale },
  ], roof, garden ? "#82b7a2" : "#a5757a");
  if (!garden) {
    const awningY = top + 32 * scale;
    for (let i = 0; i < 25; i++) {
      const x = start.x + i * wall / 25, w = wall / 25 + .3;
      panel(c, [{ x, y: awningY }, { x: x + w, y: awningY }, { x: x + w - 8 * scale, y: awningY + 17 * scale }, { x: x - 8 * scale, y: awningY + 17 * scale }], i % 2 ? "#f5d6ab" : "#b86973");
      rect(c, x - 8 * scale, awningY + 16 * scale, w, 5 * scale, i % 2 ? "#d8a787" : "#89495a", 1);
    }
  } else {
    for (let i = 0; i < 7; i++) {
      const gx = start.x + i * wall / 6;
      c.beginPath();
      c.moveTo(gx + 11 * scale, top - 17 * scale);
      c.lineTo(gx - 2 * scale, top + 11 * scale);
      c.strokeStyle = "#c7e4bc66";
      c.lineWidth = 2 * scale;
      c.stroke();
      if (i % 2) {
        for (let j = 0; j < 5; j++)
          oval(c, gx + Math.sin(j * 1.7) * 4 * scale, top + (18 + j * 6) * scale, 4 * scale, 2.5 * scale, j % 2 ? "#91ba83" : "#527d64");
      }
    }
  }

  const mid = (start.x + end.x) / 2, plaque = top + 18 * scale;
  const plaqueWidth = Math.min(249 * scale, wall * .42);
  rect(c, mid - plaqueWidth / 2, plaque - 15 * scale, plaqueWidth, 30 * scale, "#122935", 8 * scale);
  c.strokeStyle = garden ? "#b2d6a0" : "#ffcc9e";
  c.lineWidth = 2 * scale;
  c.stroke();
  c.font = `800 ${17 * scale}px Georgia, serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#fff0c8";
  c.fillText(title, mid, plaque + scale, plaqueWidth - 13 * scale);
  for (const fraction of [.25, .75]) {
    const lampX = start.x + wall * fraction;
    light(c, lampX, y - 6 * scale, 32 * scale, garden ? "#d7f3af" : "#ffbf73");
    rect(c, lampX - 6 * scale, y - 14 * scale, 12 * scale, 10 * scale, "#f9dd99", 2 * scale);
  }
}

export function paintVenue(c: Context, width: number, height: number, garden: boolean) {
  const base = c.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, garden ? "#253d44" : "#654156");
  base.addColorStop(.62, garden ? "#182f39" : "#372c46");
  base.addColorStop(1, garden ? "#12232b" : "#231c30");
  c.fillStyle = base;
  c.fillRect(0, 0, width, height);
  const unit = Math.max(20, width / 27);
  c.save();
  c.transform(1, 0, -.36, .72, 0, 0);
  for (let row = 0; row <= height / (.72 * unit); row++)
    for (let col = -1; col < (width + height / 2) / unit; col++) {
      const x = col * unit + (row % 2) * unit / 2, y = row * unit;
      rect(c, x + 1, y + 1, unit - 2, unit - 2, (row + col) % 5 === 0 ? "#d3b19010" : "#0e141b22", 4);
    }
  c.restore();
  light(c, width * .17, height * .43, width * .24, garden ? "#72b987" : "#ed9b82");
  light(c, width * .83, height * .36, width * .26, garden ? "#66c198" : "#d381a7");
  const rim = c.createRadialGradient(width / 2, height * .48, height * .16, width / 2, height * .48, width * .58);
  rim.addColorStop(0, "#100b1b00");
  rim.addColorStop(1, "#100b1b9f");
  c.fillStyle = rim;
  c.fillRect(0, 0, width, height);
}

export function paintSurround(
  c: Context, width: number, height: number, project: Project, scale: number, garden: boolean, title: string,
) {
  facade(c, project, width, scale, garden, title);
  for (const side of [-1, 1]) {
    const edge = side < 0 ? 0 : width;
    for (const [index, at] of [0.11, 0.39, 0.67, 0.93].entries()) {
      const plantPos = project(edge + side * (index % 2 ? 68 : 61), height * at);
      if (index % 2 && !garden) patioTable(c, plantPos, scale * 1.05);
      else if (index % 2 && garden) raisedGarden(c, project, edge + side * 73, height * at + 20, scale);
      else plant(c, plantPos.x, plantPos.y, scale * (index ? .96 : 1.11), index + side + 1);
    }
  }
}

export function paintFrontPlanters(c: Context, width: number, height: number, project: Project, scale: number) {
  for (const [index, fraction] of [.14, .86].entries()) {
    const p = project(width * fraction, height + 46);
    plant(c, p.x, p.y, scale * .65, index + 1);
  }
}
