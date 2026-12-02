import type Phaser from "phaser";

export function createTagFactory(textures: Phaser.Textures.TextureManager) {
  const key = "tag-factory";
  if (textures.exists(key)) return key;
  const texture = textures.createCanvas(key, 1920, 1080)!;
  const ctx = texture.getContext();
  function box(
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    color: string | CanvasGradient,
    edge?: string,
  ) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  function disk(x: number, y: number, r: number, color: string) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
  const hall = ctx.createRadialGradient(960, 490, 270, 960, 490, 1060);
  hall.addColorStop(0, "#131d29");
  hall.addColorStop(0.74, "#121f2c");
  hall.addColorStop(1, "#263842");
  ctx.fillStyle = hall;
  ctx.fillRect(0, 0, 1920, 1080);

  // Recessed service bay stays in place when the play platform retracts.
  box(63, 139, 1794, 876, 48, "#0b131f", "#35505d");
  for (let y = 166; y < 1020; y += 105)
    for (let x = 85; x < 1840; x += 174) box(x, y, 169, 99, 4, "#15222d");
  box(7, 127, 57, 897, 14, "#152631", "#45616a");
  box(1856, 127, 57, 897, 14, "#152631", "#45616a");
  for (const x of [11, 1860]) {
    for (let y = 167; y < 990; y += 126) {
      box(x, y, 48, 87, 7, "#263c47", "#405c65");
      box(x + 7, y + 6, 34, 64, 4, "#111d29");
      for (let i = 0; i < 5; i++)
        box(x + 11, y + 13 + i * 10, 26, 3, 1, "#46616a");
      box(x + 19, y + 75, 12, 4, 2, "#67c8bd");
    }
  }
  for (const x of [164, 1756]) {
    const lamp = ctx.createRadialGradient(x, 183, 9, x, 183, 170);
    lamp.addColorStop(0, "#8edfce70");
    lamp.addColorStop(1, "#8edfce00");
    ctx.fillStyle = lamp;
    ctx.fillRect(x - 170, 14, 340, 340);
    box(x - 61, 130, 122, 49, 10, "#263944", "#44646e");
    box(x - 49, 146, 98, 12, 5, "#a7f1db");
    for (const offset of [-40, -20, 0, 20, 40])
      box(x + offset - 1, 145, 2, 15, 0, "#45776f");
  }

  // Pipework crosses the two service galleries, behind the HUD.
  for (const y of [19, 106, 1041, 1063]) {
    const pipe = ctx.createLinearGradient(0, y - 9, 0, y + 10);
    pipe.addColorStop(0, "#14242c");
    pipe.addColorStop(0.39, y === 106 ? "#ae775c" : "#638a94");
    pipe.addColorStop(0.67, y === 106 ? "#81513d" : "#375460");
    pipe.addColorStop(1, "#1b2835");
    box(29, y - 9, 1862, 19, 9, pipe);
    for (const x of [101, 290, 490, 705, 960, 1215, 1430, 1630, 1819]) {
      box(x - 8, y - 12, 16, 25, 4, "#30414d", "#63838a");
    }
  }
  for (const x of [456, 588, 1332, 1464]) {
    box(x - 53, 24, 106, 92, 17, "#182a35", "#58747a");
    disk(x, 68, 40, "#43616a");
    disk(x, 68, 36, "#0c1923");
    ctx.save();
    ctx.translate(x, 68);
    ctx.fillStyle = "#4b6d75";
    for (let i = 0; i < 6; i++) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(2, 3);
      ctx.quadraticCurveTo(7, -36, 30, -16);
      ctx.quadraticCurveTo(21, 4, 2, 3);
      ctx.fill();
    }
    ctx.restore();
    disk(x, 68, 9, "#719099");
    disk(x, 68, 4, "#273f4b");
  }
  for (const x of [70, 1650]) {
    box(x, 1018, 200, 35, 7, "#263c45", "#546a70");
    for (let i = 0; i < 5; i++)
      box(x + 12 + i * 37, 1027, 28, 6, 3, i % 2 ? "#8d664b" : "#65a49c");
  }
  texture.refresh();
  return key;
}
