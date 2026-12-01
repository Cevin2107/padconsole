import { giftVenue } from "./maps";

export function paintVenue(g: CanvasRenderingContext2D, map: string, width = 800, height = 380) {
  const theme = giftVenue(map), snow = theme.id === "christmas";
  const sky = g.createLinearGradient(0, 0, 1920, 1080);
  sky.addColorStop(0, theme.shade);
  sky.addColorStop(.52, snow ? "#26365e" : theme.shade);
  sky.addColorStop(1, "#101830");
  g.fillStyle = sky; g.fillRect(0, 0, 1920, 1080);
  g.save(); g.translate(960, 563);
  const rect = (x: number, y: number, w: number, h: number, r: number, fill: string) => {
    g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  };
  const oval = (x: number, y: number, w: number, h: number, fill: string | CanvasGradient) => {
    g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, w, h, 0, 0, Math.PI * 2); g.fill();
  };
  const ground = g.createLinearGradient(0, -height, 0, height);
  ground.addColorStop(0, theme.path); ground.addColorStop(.59, theme.ground); ground.addColorStop(1, snow ? "#6c85b1" : theme.ground);
  rect(-width - 19, -height - 8, 2 * width + 38, 2 * height + 38, 58, "#172744");
  rect(-width - 9, -height - 9, 2 * width + 18, 2 * height + 18, 53, theme.accent);
  g.fillStyle = ground; g.beginPath(); g.roundRect(-width, -height, 2 * width, 2 * height, 48); g.fill();
  let seed = 47011;
  const rng = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  if (snow) {
    for (let i = 0; i < 110; i++) {
      const x = (rng() * 2 - 1) * (width - 26), y = (rng() * 2 - 1) * (height - 20);
      const drift = g.createRadialGradient(x - 7, y - 3, 0, x, y, 52);
      drift.addColorStop(0, i % 3 ? "#edf9ff58" : "#35588948");
      drift.addColorStop(1, "#95add200");
      oval(x, y, 55 + rng() * 28, 18 + rng() * 18, drift);
    }
  }
  for (let i = 0; i < 2300; i++) {
    const x = (rng() * 2 - 1) * (width - 22), y = (rng() * 2 - 1) * (height - 22);
    oval(x, y, 1 + rng() * 3, 1 + rng(), i % 2 ? "#ffffff40" : "#1b214220");
  }
  for (let side = -1; side <= 1; side += 2) {
    for (let y = -height + 43; y < height - 20; y += 30) {
      for (let i = 0; i < 4; i++) {
        const x = side * (142 + i * 31 + Math.cos(y / 100) * 18 + rng() * 11);
        rect(x - 13, y - 12, 28, 25, 8, theme.shade + "85");
        rect(x - 13, y - 13, 27, 20, 8, theme.shade + "c4");
      }
    }
  }
  if (snow) {
    const river = g.createLinearGradient(-55, 0, 55, 0);
    river.addColorStop(0, "#182d58"); river.addColorStop(.51, "#34799b"); river.addColorStop(1, "#16294a");
    g.fillStyle = river; g.fillRect(-54, -height, 108, height * 2);
    for (let i = 0; i < 95; i++) {
      const x = rng() * 83 - 41, y = (rng() * 2 - 1) * height;
      oval(x, y, 3 + rng() * 9, .9, "#83ecfd65");
    }
    for (const side of [-1, 1]) {
      for (let y = -height + 12; y < height; y += 26) {
        rect(side * 54 - 12, y - 10, 26, 23, 8, "#354a70");
        rect(side * 54 - 11, y - 13, 24, 16, 7, "#d6e6f7");
      }
      const y = side * height * .48;
      rect(-90, y - 48, 180, 106, 12, "#291d37aa");
      for (let x = -89; x < 88; x += 17) {
        rect(x, y - 48, 15, 96, 4, "#6d3b37");
        rect(x, y - 48, 13, 88, 4, x % 3 ? "#c68357" : "#e3af77");
      }
      for (const dy of [-43, 43]) {
        rect(-97, y + dy, 194, 5, 2, "#f3dda2");
        for (const x of [-95, 95]) oval(x, y + dy, 8, 10, "#7b4b41");
      }
    }
    for (const side of [-1, 1]) {
      const x = side * width * .57;
      const y = height * .13 * side;
      oval(x + 26, y + 37, 65, 24, "#2d447b4d");
      const ice = g.createLinearGradient(x - 20, y - 55, x + 27, y + 25);
      ice.addColorStop(0, "#ffffff");
      ice.addColorStop(1, "#8aa8d7");
      oval(x, y + 10, 26, 27, ice);
      oval(x - 5, y - 24, 20, 19, ice);
      rect(x - 27, y - 12, 44, 9, 4, "#d64066");
      rect(x + 5, y - 8, 8, 20, 3, "#af3051");
      rect(x - 25, y - 43, 40, 6, 2, "#312647");
      rect(x - 18, y - 60, 26, 20, 3, "#312647");
      oval(x - 11, y - 28, 2.5, 3, "#263753");
      oval(x + 2, y - 28, 2.5, 3, "#263753");
      oval(x - 1, y - 21, 7, 3, "#e7844b");
      for (let i = 0; i < 3; i++) oval(x + 1, y + i * 8 + 3, 2.7, 2.7, "#5b5182");
    }
  } else {
    oval(0, 0, width * .43, height * .62, "#19204444");
    oval(0, -12, width * .42, height * .59, theme.path + "82");
    for (let i = 0; i < 42; i++) {
      const a = i * Math.PI / 21;
      oval(Math.cos(a) * width * .42, -12 + Math.sin(a) * height * .59, 4, 4, theme.accent);
    }
    if (theme.id === "factory" || theme.id === "mall") {
      for (const side of [-1, 1]) {
        const y = side * height * .32;
        rect(-width * .53, y - 28, width * 1.06, 61, 9, "#151e38");
        rect(-width * .51, y - 25, width * 1.02, 46, 6, theme.id === "factory" ? "#476176" : "#716a99");
        for (let x = -width * .48; x < width * .49; x += 32) {
          if (theme.id === "factory") rect(x, y - 23, 6, 43, 2, "#a3bbcb75");
          else rect(x, y - 20, 23, 23, 5, "#ddd4fa54");
        }
        rect(-width * .51, y + 19, width * 1.02, 5, 2, theme.accent);
      }
    } else if (theme.id === "tropical") {
      for (const side of [-1, 1]) {
        const x = side * width * .51;
        oval(x, 0, 76, height * .86, "#217b91");
        oval(x, 0, 70, height * .8, "#40b4b5");
        for (const dy of [-.42, .42]) {
          const y = dy * height;
          for (let plank = -6; plank <= 6; plank++) rect(x + plank * 13 - 6, y - 25, 12, 50, 3, plank % 2 ? "#dcad63" : "#b77d50");
        }
      }
    } else if (theme.id === "candy") {
      for (const dy of [-.36, .36]) {
        for (let i = -10; i <= 10; i++) {
          const x = (width / 18) * i, y = dy * height + Math.cos(i * .47) * 35;
          oval(x, y + 6, 28, 17, "#3b396c95");
          oval(x, y, 26, 15, i % 2 ? "#ffcfeb" : "#a2f3e7");
          oval(x - 8, y - 5, 7, 3, "#ffffff82");
        }
      }
    } else {
      for (const x of [-width * .4, width * .4]) {
        const y = -height * .22;
        oval(x + 12, y + 48, 85, 30, "#57294a55");
        rect(x - 64, y - 20, 128, 64, 18, "#b34772");
        oval(x, y - 20, 64, 26, "#ffcfda");
        rect(x - 42, y - 48, 84, 34, 14, "#dc7494");
        oval(x, y - 48, 42, 18, "#ffd4e0");
        for (const offset of [-23, 0, 23]) {
          rect(x + offset - 3, y - 66, 6, 21, 2, "#8a59a6");
          oval(x + offset, y - 70, 4, 7, "#fff1a0");
        }
      }
    }
  }
  const pine = (x: number, y: number, size: number) => {
    oval(x + size * .17, y + 6, size * .47, size * .16, "#141f4168");
    rect(x - size * .055, y - 27, size * .11, 34, 3, "#704c45");
    for (let j = 0; j < 4; j++) {
      const top = y - size + j * size * .17, spread = size * (.24 + j * .075);
      const canopy = g.createLinearGradient(x - spread, top, x + spread, top + 36);
      canopy.addColorStop(0, snow ? "#89b7aa" : "#bdd87c"); canopy.addColorStop(.5, "#366f60"); canopy.addColorStop(1, "#193e45");
      g.fillStyle = canopy;
      g.beginPath(); g.moveTo(x - 5, top - 14); g.quadraticCurveTo(x + 8, top + 3, x + spread, top + size * .29);
      g.quadraticCurveTo(x + 10, top + size * .46, x - spread, top + size * .28);
      g.quadraticCurveTo(x - 11, top + 3, x - 5, top - 14); g.fill();
      if (snow) {
        const frost = g.createLinearGradient(x - spread, top - 11, x + spread, top + 24);
        frost.addColorStop(0, "#f6faff"); frost.addColorStop(1, "#7ea3ce");
        g.fillStyle = frost;
        g.beginPath(); g.moveTo(x - 5, top - 14); g.quadraticCurveTo(x + 2, top - 5, x + spread * .9, top + size * .22);
        for (let k = 3; k >= -3; k--) g.lineTo(x + spread * k / 3.4, top + size * (.19 + (k % 2 ? .09 : .02)));
        g.closePath(); g.fill();
      }
    }
  };
  if (snow) {
    for (const side of [-1, 1]) {
      for (let y = -height + 40; y <= height + 18; y += 98) pine(side * (width + 65 + rng() * 20), y, 72 + rng() * 33);
      for (let y = -height + 125; y < height; y += 190) {
        const x = side * (width + 31);
        const light = g.createRadialGradient(x, y - 24, 0, x, y - 24, 104);
        light.addColorStop(0, "#ffb46aa0"); light.addColorStop(.37, "#ffb36436"); light.addColorStop(1, "#ffac5800");
        oval(x, y - 24, 104, 96, light);
        rect(x - 5, y - 60, 10, 80, 3, "#62464a");
        rect(x - 13, y - 50, 26, 28, 7, "#372c43");
        rect(x - 8, y - 46, 16, 20, 4, "#ffe7a4");
      }
    }
  }
  for (const side of [-1, 1]) for (let x = -width + 30; x < width; x += 85) {
    if (snow && Math.abs(x) < 91) continue;
    const y = side * (height + (side > 0 ? 65 : 26)) + rng() * 14;
    if (snow || theme.id === "tropical") {
      pine(x, y, 55 + rng() * 49);
    } else {
      oval(x + 6, y + 10, 29, 12, "#12193666");
      if (theme.id === "birthday" || theme.id === "candy") {
        oval(x, y - 15, 22, 26, theme.accent);
        oval(x - 7, y - 26, 6, 8, "#ffffff9a");
      } else {
        rect(x - 28, y - 31, 56, 46, 9, theme.shade);
        rect(x - 21, y - 28, 42, 15, 4, theme.accent);
        rect(x - 19, y - 7, 38, 13, 3, theme.ground);
      }
    }
    if (Math.round(x) % 3 === 0) {
      const glow = g.createRadialGradient(x, y, 0, x, y, 45);
      glow.addColorStop(0, "#ffe099a0"); glow.addColorStop(1, "#ffe09900");
      oval(x, y, 45, 45, glow);
      rect(x - 6, y - 8, 12, 16, 3, "#fff1b1");
    }
  }
  g.restore();
}

export function paintTent(g: CanvasRenderingContext2D, color: string) {
  const poly = (points: readonly number[], fill: string | CanvasGradient) => {
    g.beginPath(); g.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.closePath(); g.fillStyle = fill; g.fill();
  };
  const oval = (x: number, y: number, rx: number, ry: number, fill: string) => {
    g.fillStyle = fill; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI); g.fill();
  };
  for (let i = 0; i < 7; i++) oval(110 + i, 137 + i, 79 - i * 3, 30 - i * 2, "#10163016");
  poly([20, 130, 139, 130, 203, 112, 80, 108], "#493346");
  poly([21, 130, 138, 130, 138, 143, 21, 144], "#675143");
  poly([138, 130, 203, 112, 202, 124, 138, 143], "#392f3b");
  const roof = g.createLinearGradient(70, 26, 153, 136);
  roof.addColorStop(0, "#fff1c3"); roof.addColorStop(.31, color); roof.addColorStop(1, "#252849");
  poly([76, 35, 143, 12, 202, 110, 137, 131], roof);
  const front = g.createLinearGradient(55, 39, 130, 135);
  front.addColorStop(0, "#fff4d6"); front.addColorStop(.4, color); front.addColorStop(1, "#523c64");
  poly([23, 129, 76, 35, 137, 131], front);
  poly([76, 35, 143, 12, 151, 26, 77, 47, 67, 57], "#fff9edbc");
  poly([76, 48, 91, 76, 128, 126, 123, 126, 76, 58, 32, 125, 26, 125], "#ffe9bfa3");
  poly([55, 130, 76, 78, 107, 131], "#1b203b");
  poly([57, 128, 76, 84, 83, 108, 68, 130], "#ecad64");
  poly([69, 130, 81, 109, 100, 130], "#6e414d");
  oval(149, 121, 6, 8, "#f9e4ab");
  oval(145, 123, 19, 10, "#ffce6735");
  g.lineWidth = 2; g.strokeStyle = "#e5d3b69c";
  g.beginPath(); g.moveTo(35, 108); g.lineTo(8, 144); g.moveTo(187, 93); g.lineTo(211, 130); g.stroke();
  for (const [x, y] of [[8, 144], [211, 130]]) oval(x, y, 4, 5, "#765b55");
}

