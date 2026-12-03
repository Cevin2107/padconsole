export function drawCity(g: CanvasRenderingContext2D, time: number, camera = 0) {
  const rect = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const sky = g.createLinearGradient(0, 0, 0, 900);
  sky.addColorStop(0, "#87b6dc"); sky.addColorStop(.7, "#e3e5d7"); sky.addColorStop(1, "#a7b6ca");
  g.fillStyle = sky; g.fillRect(0, 0, 1600, 900);
  for (let i = 0; i < 6; i++) {
    const x = (i * 318 + time * (7 + i % 3)) % 1950 - 140;
    g.fillStyle = "#fff5db8e";
    g.beginPath(); g.ellipse(x, 124 + i * 51 % 190, 77, 21, 0, 0, Math.PI * 2); g.fill();
  }
  for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 13; i++) {
    const x = (i * 137 + 1781 - camera * (layer ? .45 : .22)) % 1781 + (layer ? 37 : -31), width = 92 + i % 4 * 8;
    const top = 695 - 210 - ((i * 147 + layer * 58) % 251);
    const colors = layer ? ["#8ea8b7", "#b1b9b5", "#a3adc7", "#acbcb4"] : ["#aabbce", "#bbc9ca", "#aabdc3", "#b6bfca"];
    rect(x, top, width, 725 - top, colors[i % 4]);
    rect(x, top, width, 6, "#e0e0ca");
    rect(x + width - 12, top + 6, 12, 719 - top, "#61768a34");
    if (layer) {
      rect(x + 12, top - 13, Math.min(57, width - 32), 13, "#8796a5");
      for (let y = top + 25; y < 672; y += 36) for (let dx = 14; dx < width - 22; dx += 24)
        rect(x + dx, y, 13, 18, ((y + dx) % 7 < 3) ? "#f3ddae9a" : "#dcf0e970");
    }
  }
  rect(0, 733, 1600, 167, "#6f869e"); rect(0, 741, 1600, 11, "#dee7da");
  for (let x = 0; x < 1600; x += 92) rect(x, 810, 41, 3, "#d9d6bd88");
  for (let i = 0; i < 4; i++) {
    const x = (i * 493 + time * (43 + 8 * i)) % 1800 - 110;
    const y = 790 + (i % 2) * 50;
    rect(x, y, 90, 21, ["#dd9f9b", "#e4ba85", "#9cb2c7", "#a9b991"][i]);
    rect(x + 21, y - 13, 49, 15, "#d5e4e0");
    rect(x + 8, y + 17, 15, 9, "#344054"); rect(x + 66, y + 17, 15, 9, "#344054");
  }
}

