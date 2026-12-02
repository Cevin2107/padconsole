export function drawTown(g: CanvasRenderingContext2D, time: number) {
  const rect = (x: number, y: number, w: number, h: number, r: number, ink: string) => {
    g.fillStyle = ink; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill();
  };
  const oval = (x: number, y: number, rx: number, ry: number, ink: string) => {
    g.fillStyle = ink; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); g.fill();
  };
  const roof = (x: number, y: number, width: number, lift: number, ink: string) => {
    g.fillStyle = ink; g.beginPath();
    g.moveTo(x - 12, y); g.lineTo(x + width * .46, y - lift); g.lineTo(x + width + 14, y); g.closePath(); g.fill();
  };
  const sky = g.createLinearGradient(0, 0, 0, 780);
  sky.addColorStop(0, "#96cfdb"); sky.addColorStop(1, "#fae8c9");
  g.fillStyle = sky; g.fillRect(0, 0, 1600, 900);
  oval(1268, 202, 82, 82, "#ffefb8");
  for (let i = 0; i < 7; i++) {
    const x = (i * 282 + time * (8 + i % 3)) % 1940 - 140, y = 105 + i * 59 % 260;
    oval(x, y, 88, 19, "#fff8e8a6");
    oval(x - 18, y - 12, 38, 23, "#fff8e8a6");
    oval(x + 23, y - 10, 31, 28, "#fff8e8a6");
  }
  for (let i = 0; i < 12; i++) {
    const x = i * 147 - 43, h = 132 + (i * 73) % 166, y = 668 - h;
    rect(x, y, 144, h, 5, i % 2 ? "#c2c9af" : "#acc5b7");
    roof(x, y + 5, 144, 50 + i % 5 * 10, i % 2 ? "#c6a3a1" : "#9aafb3");
  }
  const homes = ["#e6b690", "#f3d6a7", "#c4ce9e", "#e6b5a8", "#e9c3a3", "#c8c7a4", "#efd2ac", "#d9ab99"];
  const roofs = ["#a8716f", "#b17872", "#7a9b9b", "#bd7e69"];
  for (let i = 0; i < homes.length; i++) {
    const x = 201 * i - 35, w = 177, h = 151 + i * 61 % 142, y = 718 - h;
    rect(x + 9, y + 12, w, h, 7, "#68667b27");
    rect(x, y, w, h, 7, homes[i]);
    rect(x + 9, y + 3, 12, h - 9, 3, "#fbdfb75c");
    roof(x, y + 5, w, 73, roofs[i % roofs.length]);
    rect(x - 10, y + 1, w + 20, 11, 5, "#906964a0");
    for (let row = 1; row < 4; row++) {
      const left = x + row * 13 - 3, top = y - row * 14;
      rect(left, top, w - row * 28 + 8, 3, 1, "#f8d3ad36");
    }
    if (i % 2) {
      rect(x + 127, y - 47, 19, 43, 3, "#c09184");
      for (let j = 0; j < 4; j++) {
        const drift = (time * 12 + j * 17) % 75;
        oval(x + 134 + drift * .5, y - 57 - drift, 8 + drift * .16, 5 + drift * .12, "#fffdf359");
      }
    }
    for (const dx of [25, 105]) {
      rect(x + dx - 3, y + 31, 44, 52, 7, "#f6deb8");
      rect(x + dx, y + 34, 38, 45, 5, "#739da3");
      rect(x + dx + 17, y + 34, 3, 45, 1, "#f5e2bd");
      rect(x + dx, y + 52, 38, 3, 1, "#f5e2bd");
      rect(x + dx - 5, y + 80, 49, 7, 3, "#ad7e76");
      for (let f = 0; f < 5; f++) oval(x + dx + f * 8, y + 77 - f % 2 * 4, 4, 4, f % 2 ? "#edb96d" : "#e89589");
    }
    rect(x + 67, 651, 45, 70, 10, "#8f8588");
    if (i % 3 === 0) for (let j = 0; j < 7; j++)
      rect(x + 40 + j * 14, 642, 14, 22, 3, j % 2 ? "#f2d4b4" : "#ce8c84");
  }
  for (const x of [157, 653, 943, 1463]) {
    rect(x, 589, 7, 132, 3, "#7c8c91");
    rect(x - 8, 585, 23, 27, 5, "#80979a");
    rect(x - 4, 588, 15, 18, 3, "#ffe4a8");
    oval(x + 3, 596, 23, 21, "#ffe8ae44");
  }
  rect(0, 717, 1600, 183, 0, "#77a3a7");
  for (let i = 0; i < 46; i++) oval((i * 73 + time * 16) % 1660, 736 + (i * 47) % 161, 24, 2, "#c8e3ce52");
  g.strokeStyle = "#8c9a9169"; g.lineWidth = 2;
  g.beginPath(); g.moveTo(30, 283); g.quadraticCurveTo(510, 447, 982, 270); g.stroke();
  for (let i = 0; i < 17; i++) {
    const a = i / 16, x = 30 + a * 952, y = (1 - a) ** 2 * 283 + 2 * a * (1 - a) * 447 + a ** 2 * 270;
    g.fillStyle = ["#e6a88b", "#f5d184", "#99b7ae"][i % 3];
    g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x + 12, y - 1); g.lineTo(x + Math.sin(time * 3 + i) * 4, y + 22); g.fill();
  }
}
