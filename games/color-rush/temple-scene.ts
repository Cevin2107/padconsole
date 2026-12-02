import Phaser from "phaser";
import { colors, type World } from "../../packages/shared/model";
import { sound, prefs } from "../../packages/shared/audio";
import { rules, territoryColors, territoryMarks } from "./config";
import { templeProjection, type TempleProjection } from "./projection";
import type { Tile, TileUpdate } from "./types";
import { TileReplica } from "./replica";

type Point = { x: number; y: number };
type Plate = {
  layer: Phaser.GameObjects.Graphics;
  mark: Phaser.GameObjects.Text;
  points: Point[];
  revision: number;
  paintedAt: number;
};
const fill = (
  g: Phaser.GameObjects.Graphics,
  points: Point[],
  color: number,
  alpha = 1,
) => g.fillStyle(color, alpha).fillPoints(points, true);
const shade = (color: number, ratio: number) =>
  Phaser.Display.Color.IntegerToColor(color).darken(ratio).color;
const moveY = (points: Point[], dy: number) =>
  points.map((p) => ({ ...p, y: p.y + dy }));
function inset(points: Point[], scale: number) {
  const center = points.reduce(
    (a, p) => ({ x: a.x + p.x / 4, y: a.y + p.y / 4 }),
    { x: 0, y: 0 },
  );
  return points.map((p) => ({
    x: center.x + (p.x - center.x) * scale,
    y: center.y + (p.y - center.y) * scale,
  }));
}
function tileFace(
  g: Phaser.GameObjects.Graphics,
  shape: Point[],
  color: number,
) {
  const top = inset(shape, 0.94);
  const bevel = inset(top, 0.78);
  const lip = moveY(top, 6);
  fill(g, [top[3], top[2], lip[2], lip[3]], shade(color, 53));
  fill(g, top, shade(color, 22));
  fill(g, [top[0], top[1], bevel[1], bevel[0]], 0xffedcc, 0.47);
  fill(g, [top[0], bevel[0], bevel[3], top[3]], 0xffedd7, 0.25);
  fill(g, bevel, color);
  fill(g, inset(bevel, 0.78), 0xffefd9, 0.11);
  return top;
}
export class TempleScene extends Phaser.Scene {
  private world?: World;
  private prev?: World;
  private arrived = 0;
  private board?: Phaser.GameObjects.Container;
  private grid?: {
    cols: number;
    rows: number;
    project: TempleProjection;
    plates: Plate[];
  };
  private replica = new TileReplica();
  private requested = -1;
  private lastSound = 0;
  private ready = false;
  private benchmark = new URLSearchParams(location.search).has("benchmark");
  private actors = new Map<
    number,
    {
      pose: Phaser.GameObjects.Sprite;
      shadow: Phaser.GameObjects.Ellipse;
      text: Phaser.GameObjects.Text;
      trail: Phaser.GameObjects.Graphics;
      dashing: boolean;
    }
  >();
  private sparks: Phaser.GameObjects.Image[] = [];
  constructor(private sync: () => void) {
    super("golden-temple");
  }
  preload() {
    this.load.spritesheet("temple-beasts", "/art/wrestlers.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
  }
  create() {
    this.cameras.main.setBackgroundColor("#171019");
    this.ready = true;
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffde98).fillRect(0, 0, 6, 6);
    g.generateTexture("temple-spark", 6, 6);
    g.destroy();
    for (let i = 0; i < 36; i++)
      this.sparks.push(
        this.add.image(0, 0, "temple-spark").setDepth(1500).setVisible(false),
      );
  }
  tilePacket(p: TileUpdate) {
    const status = this.replica.apply(p);
    if (status === "applied") {
      this.requested = -1;
    }
    if (status === "gap") {
      if (this.requested !== p.revision) {
        this.requested = p.revision;
        this.sync();
      }
    }
  }
  snapshot(w: World) {
    const key = w.roundKey ?? 0;
    if (
      this.replica.roundKey !== key ||
      this.replica.revision < (w.territory?.revision ?? 0)
    ) {
      if (this.requested !== w.territory?.revision) {
        this.requested = w.territory?.revision ?? 0;
        this.sync();
      }
    }
    if (this.world?.roundKey !== w.roundKey) {
      this.board?.destroy(true);
      this.board = undefined;
      this.grid = undefined;
      for (const a of this.actors.values()) {
        a.pose.destroy();
        a.text.destroy();
        a.shadow.destroy();
        a.trail.destroy();
      }
      this.actors.clear();
    }
    this.prev = this.world?.roundKey === w.roundKey ? this.world : undefined;
    this.world = w;
    this.arrived = performance.now();
  }
  private floor(cols: number, rows: number) {
    const project = templeProjection(cols, rows),
      width = cols * rules.tileSize,
      height = rows * rules.tileSize;
    const vertices = Array.from({ length: rows + 1 }, (_, r) =>
      Array.from({ length: cols + 1 }, (_, c) =>
        project(c * rules.tileSize, r * rules.tileSize),
      ),
    );
    const [nw, ne, sw, se] = [
      project(0, 0),
      project(width, 0),
      project(0, height),
      project(width, height),
    ];
    this.board = this.add.container(0, 0).setDepth(-10);
    const g = this.add.graphics();
    this.board.add(g);
    for (const x of [108, 1812]) {
      g.fillStyle(0x211829).fillRoundedRect(x - 69, 22, 138, 221, 22);
      g.fillStyle(0x6d493c).fillRoundedRect(x - 57, 38, 114, 191, 17);
      g.fillStyle(0xbd8657).fillRoundedRect(x - 49, 49, 98, 17, 6);
      for (const dx of [-37, -19, 19, 37])
        g.fillStyle(0x32232b, 0.39).fillRect(x + dx - 2, 71, 5, 106);
      g.fillStyle(0xffc77b, 0.13).fillCircle(x, 104, 41);
      g.fillStyle(0xffbf68, 0.7).fillCircle(x, 104, 10);
    }
    g.fillStyle(0x4c3040).fillRect(0, 176, 1920, 904);
    for (let y = 176; y < 1080; y += 28) {
      g.fillStyle(0x201526, ((y - 176) / 904) * 0.8).fillRect(0, y, 1920, 28);
    }
    g.fillStyle(0x604035).fillRect(0, 176, 1920, 128);
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 19; i++) {
        const x = i * 110 - (row % 2) * 56,
          y = 176 + row * 40;
        g.fillStyle((i + row) % 3 === 0 ? 0xa67150 : 0x8c5744).fillRoundedRect(
          x,
          y,
          105,
          36,
          4,
        );
        g.lineStyle(2, 0xd8a170, 0.22).lineBetween(
          x + 4,
          y + 3,
          x + 101,
          y + 3,
        );
      }
    g.fillStyle(0x100c14, 0.66).fillEllipse(960, 946, 1750, 165);
    // Carved frieze is flush with the rear wall and above the deck.
    g.fillStyle(0x51313a).fillRoundedRect(704, 193, 512, 74, 12);
    g.lineStyle(3, 0xd3975e).strokeRoundedRect(709, 198, 502, 64, 10);
    for (const x of [765, 820, 875, 1045, 1100, 1155]) {
      g.lineStyle(3, 0xb77d53).strokeCircle(x, 230, 13);
      g.fillStyle(0x64ae98).fillCircle(x, 230, 5);
    }
    g.fillStyle(0x392635).fillCircle(960, 230, 38);
    g.lineStyle(4, 0xf3bf76).strokeCircle(960, 230, 33);
    for (let i = 0; i < 8; i++) {
      const angle = (i * Math.PI) / 4;
      g.fillStyle(0xdca468).fillCircle(
        960 + 23 * Math.cos(angle),
        230 + 23 * Math.sin(angle),
        3,
      );
    }
    fill(
      g,
      [
        { x: 960, y: 213 },
        { x: 976, y: 230 },
        { x: 960, y: 247 },
        { x: 944, y: 230 },
      ],
      0x74c4ae,
    );
    fill(
      g,
      [
        { x: 960, y: 213 },
        { x: 960, y: 230 },
        { x: 944, y: 230 },
      ],
      0xb2e1c4,
    );
    g.fillStyle(0xc28a58).fillRect(nw.x - 8, nw.y - 20, ne.x - nw.x + 16, 10);
    g.fillStyle(0x59362f).fillRect(nw.x - 8, nw.y - 10, ne.x - nw.x + 16, 15);
    fill(g, [nw, ne, se, sw], 0x35212b);
    for (const [back, front, d] of [
      [nw, sw, -1],
      [ne, se, 1],
    ] as const) {
      const outerBack = { x: back.x + d * 112, y: back.y - 67 },
        outerFront = { x: front.x + d * 94, y: front.y - 15 };
      const rail = [outerBack, back, front, outerFront];
      const cap = moveY(rail, -30);
      const wallTop = moveY([cap[0], cap[3]], -55);
      fill(g, [wallTop[0], wallTop[1], cap[3], cap[0]], 0x83503b);
      const coping = wallTop.map((p) => ({ x: p.x + d * 17, y: p.y - 9 }));
      fill(g, [coping[0], coping[1], wallTop[1], wallTop[0]], 0xe3a86b);
      g.lineStyle(3, 0xc89058, 0.9).lineBetween(
        wallTop[0].x,
        wallTop[0].y,
        wallTop[1].x,
        wallTop[1].y,
      );
      fill(g, [cap[1], cap[2], front, back], 0x704136);
      fill(
        g,
        [cap[2], cap[3], moveY(rail, 18)[3], moveY(rail, 18)[2]],
        0x56313a,
      );
      fill(g, cap, 0xbc8051);
      fill(g, inset(cap, 0.86), 0x9a6042);
      g.lineStyle(3, 0xedba77, 0.75).strokePoints(cap, true);
      for (let i = 1; i < 13; i++) {
        const t = i / 13;
        const a = Phaser.Math.Linear(outerBack.x, outerFront.x, t);
        const b = Phaser.Math.Linear(back.x, front.x, t);
        const ay = Phaser.Math.Linear(outerBack.y, outerFront.y, t) - 30;
        const by = Phaser.Math.Linear(back.y, front.y, t) - 30;
        g.lineStyle(2, 0x4b2b33, 0.72).lineBetween(a, ay - 55, a, ay);
        if (i % 4 === 2) {
          fill(
            g,
            [
              { x: a - 11, y: ay - 60 },
              { x: a + 11, y: ay - 60 },
              { x: a + 13, y: ay + 5 },
              { x: a - 13, y: ay + 5 },
            ],
            0xb77b50,
          );
          g.fillStyle(0xe8af72).fillRect(a - 15, ay - 60, 30, 7);
        }
        g.lineStyle(3, 0x301d28, 0.72).lineBetween(a, ay, b, by);
        if (i % 3 === 1) {
          const x = Phaser.Math.Linear(a, b, 0.47);
          const y = Phaser.Math.Linear(ay, by, 0.47) + 16;
          fill(
            g,
            [
              { x: x - 11, y },
              { x, y: y - 8 },
              { x: x + 11, y },
              { x, y: y + 8 },
            ],
            0xe6b778,
          );
          g.fillStyle(0x518773).fillCircle(x, y, 4);
        }
      }
    }
    fill(
      g,
      [sw, se, { x: se.x, y: se.y + 42 }, { x: sw.x, y: sw.y + 42 }],
      0x654036,
    );
    g.lineStyle(5, 0xc18c58).lineBetween(sw.x, sw.y + 3, se.x, se.y + 3);
    g.lineStyle(2, 0xa36c49).lineBetween(sw.x, sw.y + 31, se.x, se.y + 31);
    for (let x = sw.x + 37; x < se.x - 20; x += 72) {
      fill(
        g,
        [
          { x: x - 8, y: sw.y + 19 },
          { x, y: sw.y + 12 },
          { x: x + 8, y: sw.y + 19 },
          { x, y: sw.y + 26 },
        ],
        0xc99058,
        0.7,
      );
    }
    // Keep torch supports beyond the outer rails.
    for (const x of [nw.x - 230, ne.x + 230]) {
      g.fillStyle(0x432934).fillRoundedRect(x - 29, 181, 67, 114, 7);
      g.fillStyle(0x795043).fillRoundedRect(x - 36, 175, 65, 113, 6);
      g.fillStyle(0xa97451).fillRect(x - 34, 183, 20, 91);
      g.fillStyle(0xba8455)
        .fillRect(x - 41, 175, 74, 10)
        .fillRect(x - 39, 274, 70, 12);
      g.fillStyle(0x4c2c2d).fillTriangle(x - 16, 226, x + 13, 226, x - 2, 252);
      for (let radius = 79; radius >= 19; radius -= 10) {
        g.fillStyle(0xff9b43, 0.055).fillCircle(x - 3, 210, radius);
      }
      fill(
        g,
        [
          { x: x - 15, y: 223 },
          { x: x - 23, y: 208 },
          { x: x - 14, y: 194 },
          { x: x - 5, y: 199 },
          { x: x, y: 180 },
          { x: x + 15, y: 206 },
          { x: x + 11, y: 223 },
        ],
        0xf29542,
      );
      g.fillStyle(0xffde85).fillTriangle(x - 12, 224, x + 8, 224, x, 200);
    }
    const plates: Plate[] = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const points = inset(
          [
            vertices[r][c],
            vertices[r][c + 1],
            vertices[r + 1][c + 1],
            vertices[r + 1][c],
          ],
          0.94,
        );
        const center = project(
          (c + 0.5) * rules.tileSize,
          (r + 0.5) * rules.tileSize,
        );
        const stone = [0x827075, 0x8c777b, 0x78666f][(c + 2 * r) % 3];
        tileFace(g, points, stone);
        const layer = this.add.graphics().setVisible(false),
          mark = this.add
            .text(center.x, center.y, "", {
              fontFamily: "system-ui",
              fontStyle: "bold",
              fontSize: Math.round(28 * center.scale) + "px",
              color: "#151220",
            })
            .setOrigin(0.5)
            .setAlpha(0.52)
            .setVisible(false);
        this.board.add([layer, mark]);
        plates.push({ layer, mark, points, revision: -1, paintedAt: -100 });
      }
    if (this.textures.exists("temple-floor"))
      this.textures.remove("temple-floor");
    g.generateTexture("temple-floor", 1920, 1080);
    g.destroy();
    this.board.addAt(this.add.image(0, 0, "temple-floor").setOrigin(0), 0);
    this.grid = { cols, rows, project, plates };
  }
  private plate(plate: Plate, tile: Tile | undefined, time: number) {
    if (!tile || tile.owner < 0) {
      plate.layer.setVisible(false);
      plate.mark.setVisible(false);
      plate.revision = 0;
      return;
    }
    const rev = tile?.revision ?? 0;
    const changed = rev !== plate.revision;
    if (changed) {
      plate.paintedAt = plate.revision < 0 ? -100 : time;
      plate.revision = rev;
    }
    const elapsed = time - plate.paintedAt;
    if (!changed && elapsed > 0.19 && elapsed < 1) {
      plate.paintedAt = -100;
    } else if (!changed && elapsed >= 0.19) return;
    const active = elapsed >= 0 && elapsed < 0.17,
      k = active ? elapsed / 0.17 : 1;
    const shape = inset(plate.points, 1 - 0.05 * Math.sin(Math.PI * k));
    const color = parseInt(territoryColors[tile.owner].slice(1), 16);
    const g = plate.layer;
    g.setVisible(true).clear();
    const top = tileFace(g, shape, color);
    if (active && prefs.flash) fill(g, top, 0xfff5c7, 0.26 * (1 - k));
    plate.mark.setVisible(true).setText(territoryMarks[tile.owner]);
    if (changed && tile && tile.revision > 0 && active) {
      const spark = this.sparks.find((s) => !s.visible);
      if (spark) {
        spark
          .setVisible(true)
          .setPosition(plate.mark.x, plate.mark.y)
          .setAlpha(1)
          .setTint(color)
          .setScale(1);
        this.tweens.add({
          targets: spark,
          y: spark.y - 22,
          alpha: 0,
          scale: 0.2,
          duration: 160,
          onComplete: () => spark.setVisible(false),
        });
      }
      if (performance.now() - this.lastSound >= 110) {
        this.lastSound = performance.now();
        sound(tile.previousOwner >= 0 ? "pickup" : "tile");
      }
    }
  }
  update() {
    const w = this.world,
      area = w?.territory;
    if (!this.ready || !w || !area) return;
    if (!this.grid) this.floor(area.cols, area.rows);
    const { project, plates } = this.grid!;
    const now = performance.now(),
      blend = Phaser.Math.Clamp((now - this.arrived) / (1000 / 30), 0, 1);
    for (const [i, p] of plates.entries())
      this.plate(
        p,
        this.replica.roundKey === w.roundKey
          ? this.replica.tiles[i]
          : undefined,
        now / 1000,
      );
    for (const p of w.players) {
      let a = this.actors.get(p.id);
      if (!a) {
        a = {
          shadow: this.add.ellipse(0, 0, 1, 1, 0x211423, 0.63).setDepth(1),
          pose: this.add.sprite(0, 0, "temple-beasts").setOrigin(0.5, 0.86),
          text: this.add
            .text(0, 0, "", {
              fontFamily: "system-ui",
              fontSize: "22px",
              fontStyle: "bold",
              color: "#fff",
              stroke: "#241820",
              strokeThickness: 5,
            })
            .setOrigin(0.5, 1),
          trail: this.add.graphics().setDepth(2),
          dashing: false,
        };
        this.actors.set(p.id, a);
      }
      const prev = this.prev?.players.find((other) => other.id === p.id) ?? p;
      const f = project(
        Phaser.Math.Linear(prev.x, p.x, blend),
        Phaser.Math.Linear(prev.y, p.y, blend),
      );
      const running = Math.hypot(p.vx, p.vy) > 25;
      const frame = p.dash
        ? 4
        : running
          ? 2 + (Math.floor(w.t * 11) % 2)
          : Math.floor(w.t * 2) % 2;
      const color = parseInt(
        (territoryColors[p.id] ?? colors[p.id]).slice(1),
        16,
      );
      a.shadow
        .setPosition(f.x + 8 * f.scale, f.y + 4 * f.scale)
        .setDisplaySize(79 * f.scale, 24 * f.scale);
      a.pose
        .setFrame((p.avatar ?? p.id) * 6 + frame)
        .setPosition(f.x, f.y)
        .setScale(f.scale * 1.04 * (p.dash ? 1.1 : 1), f.scale * 1.04)
        .setFlipX(p.fx < -0.2)
        .setRotation(
          running ? Phaser.Math.Clamp(p.fx, -1, 1) * (p.dash ? 0.17 : 0.06) : 0,
        )
        .setDepth(50 + f.y);
      a.pose.setAlpha(p.online ? 1 : 0.52);
      a.text
        .setText(
          territoryMarks[p.id] +
            " " +
            p.name +
            (p.online ? "" : " · Mất kết nối"),
        )
        .setPosition(f.x, f.y - 92 * f.scale)
        .setDepth(1200 + f.y * 0.2);
      a.trail.clear();
      if (p.dash) {
        const back = project(p.x - p.fx * 38, p.y - p.fy * 38);
        a.trail.lineStyle(6, color, 0.65).lineBetween(back.x, back.y, f.x, f.y);
        if (!a.dashing) sound("dash");
      }
      a.dashing = p.dash > 0;
    }
    if (this.benchmark && this.prev) {
      const sample = (blend >= 0.35 ? w : this.prev).players.find(
        (p) => p.sample,
      )?.sample;
      this.game.events.once("postrender", () =>
        window.dispatchEvent(
          new CustomEvent("arena:frame", {
            detail: { sample, time: Date.now(), tick: w.t },
          }),
        ),
      );
    }
  }
}
