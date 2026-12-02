import type Phaser from "phaser";
import type { MapName } from "../../packages/shared/model";

export function sumoTextures(
  textures: Phaser.Textures.TextureManager,
  map: MapName,
) {
  const island = map === "Đảo nổi";
  const ice = map === "Sông băng";
  const backdrop = island
    ? "sumo-coast"
    : ice
      ? "glacier-river"
      : "caldera-basin";
  const ground = island ? "sumo-sand" : ice ? "glacier-floe" : "caldera-crust";
  if (textures.exists(backdrop)) return { backdrop, ground };

  function paint(
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void,
  ) {
    const texture = textures.createCanvas(key, width, height)!;
    draw(texture.getContext());
    texture.refresh();
  }
  let seed = ice ? 147 : 892;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  function polygon(
    ctx: CanvasRenderingContext2D,
    points: number[][],
    color: string,
  ) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  paint(backdrop, 1920, 1080, (ctx) => {
    const basin = ctx.createRadialGradient(960, 550, 160, 960, 550, 1020);
    basin.addColorStop(0, island ? "#399eab" : ice ? "#397d9f" : "#ec7c32");
    basin.addColorStop(0.56, island ? "#235985" : ice ? "#256582" : "#ad412d");
    basin.addColorStop(1, island ? "#102a4c" : ice ? "#142e50" : "#351e33");
    ctx.fillStyle = basin;
    ctx.fillRect(0, 0, 1920, 1080);
    for (let i = 0; i < (ice || island ? 92 : 54); i++) {
      const x = random() * 1920,
        y = random() * 1080,
        w = 30 + random() * 165;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(
        x + w * 0.26,
        y - 16,
        x + w * 0.67,
        y + 14,
        x + w,
        y - 4,
      );
      ctx.strokeStyle =
        ice || island
          ? i % 2
            ? "#83d9ec40"
            : "#123c6460"
          : i % 2
            ? "#ffc46e60"
            : "#751f32a0";
      ctx.lineWidth = ice || island ? (i % 4) + 2 : (i % 4) * 2 + 3;
      ctx.stroke();
    }
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side === 1 ? 1920 : 0, 0);
      ctx.scale(-side, 1);
      for (let i = 0; i < 10; i++) {
        const x = 30 + random() * 205,
          y = i * 127 + random() * 45,
          h = 45 + random() * 126;
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(0.63 + random() * 0.62, 0.72 + random() * 0.37);
        ctx.translate(-x, -y);
        const high = [x - 58, y - h],
          peak = [x + 14, y - h * 0.76],
          right = [x + 91, y + 35];
        const foot = [x - 38, y + 66],
          left = [x - 109, y + 8];
        polygon(
          ctx,
          [[x - 123, y + 27], right, [x + 80, y + 65], [x - 82, y + 88]],
          "#181c344e",
        );
        polygon(
          ctx,
          [high, peak, right, foot, left],
          island ? "#416475" : ice ? "#4d87ac" : "#452b37",
        );
        polygon(
          ctx,
          [high, peak, [x - 9, y + 30], left],
          island ? "#74948b" : ice ? "#acd9e7" : "#775048",
        );
        polygon(
          ctx,
          [peak, right, foot, [x - 9, y + 30]],
          island ? "#446e80" : ice ? "#70afc8" : "#583745",
        );
        polygon(
          ctx,
          [high, peak, [x + 40, y - 20], [x - 12, y - 31], [x - 67, y - 21]],
          island ? "#abc38d" : ice ? "#e1f8f7" : "#926254",
        );
        if (island) {
          ctx.beginPath();
          ctx.ellipse(x + 14, y + 50, 94, 27, -0.08, 0.15, Math.PI * 0.9);
          ctx.strokeStyle = "#b6f3ef66";
          ctx.lineWidth = 5;
          ctx.stroke();
        } else if (!ice)
          polygon(
            ctx,
            [
              [x - 11, y - 40],
              [x + 10, y - 12],
              [x + 38, y - 6],
              [x + 69, y + 32],
              [x + 26, y + 5],
              [x + 5, y + 4],
            ],
            "#f98648",
          );
        ctx.restore();
      }
      ctx.restore();
    }
  });

  if (island) return { backdrop, ground };
  paint(ground, 800, 800, (ctx) => {
    const base = ctx.createRadialGradient(330, 290, 40, 400, 400, 410);
    base.addColorStop(0, ice ? "#d5f4ef" : "#8c6560");
    base.addColorStop(0.78, ice ? "#88c8db" : "#62434e");
    base.addColorStop(1, ice ? "#5f9dbc" : "#493445");
    ctx.beginPath();
    ctx.arc(400, 400, 400, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 800, 800);
    for (let i = 0; i < 48; i++) {
      const x = random() * 840 - 20,
        y = random() * 840 - 20,
        size = 26 + random() * 105;
      polygon(
        ctx,
        [
          [x - size, y],
          [x - size * 0.24, y - size * 0.47],
          [x + size, y - size * 0.35],
          [x + size * 0.56, y + size * 0.25],
          [x - size * 0.35, y + size * 0.35],
        ],
        ice
          ? i % 2
            ? "#dcfffa30"
            : "#5196b326"
          : i % 2
            ? "#bc837b22"
            : "#33263836",
      );
      if (i % 3 !== 0) continue;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.8, y + 12);
      ctx.lineTo(x - size * 0.15, y - 7);
      ctx.lineTo(x + size * 0.22, y + 6);
      ctx.lineTo(x + size * 0.7, y - 15);
      ctx.strokeStyle = ice ? "#f3ffff8c" : "#f1874f6b";
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    for (const [r, width, color] of [
      [394, 12, ice ? "#78c1d8" : "#a65c47"],
      [385, 5, ice ? "#edffff" : "#ffbf78"],
      [369, 2, ice ? "#efffff97" : "#fbb47287"],
    ] as const) {
      ctx.beginPath();
      ctx.arc(400, 400, r, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  });
  return { backdrop, ground };
}
