import Phaser from "phaser";
import { colors, type World } from "../../packages/shared/model";
import { effect, prefs } from "../../packages/shared/audio";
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
  fill(g, moveY(shape, 6), shade(color, 55));
  fill(g, shape, 0x29202b);
  const top = inset(shape, 0.92);
  fill(g, top, color);
  fill(g, inset(top, 0.8), 0xffffff, 0.09);
  g.lineStyle(2, 0xffefd3, 0.4).lineBetween(
    top[0].x,
    top[0].y,
    top[1].x,
    top[1].y,
  );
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
    this.cameras.main.setBackgroundColor("#22181c");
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
    g.fillStyle(0x34242a).fillRect(0, 138, 1920, 942);
    g.fillStyle(0x624139).fillRect(0, 146, 1920, 118);
    for (let row = 0; row < 3; row++)
      for (let i = 0; i < 19; i++) {
        const x = i * 110 - (row % 2) * 56,
          y = 148 + row * 40;
        g.fillStyle((i + row) % 3 === 0 ? 0x9d7051 : 0x8a5d48).fillRoundedRect(
          x,
          y,
          105,
          36,
          4,
        );
        g.lineStyle(2, 0xd8a170, 0.38).lineBetween(
          x + 4,
          y + 3,
          x + 101,
          y + 3,
        );
      }
    fill(g, [nw, ne, se, sw], 0x241c23);
    for (const [back, front, d] of [
      [nw, sw, -1],
      [ne, se, 1],
    ] as const) {
      const outerBack = { x: back.x + d * 112, y: back.y - 67 },
        outerFront = { x: front.x + d * 94, y: front.y - 15 };
      fill(g, [outerBack, back, front, outerFront], 0x553338);
      const cap = moveY([outerBack, back, front, outerFront], -28);
      fill(g, cap, 0xb98556);
      g.lineStyle(4, 0xf4c88a).strokePoints(cap, true);
    }
    fill(
      g,
      [sw, se, { x: se.x, y: se.y + 42 }, { x: sw.x, y: sw.y + 42 }],
      0x755041,
    );
    g.lineStyle(5, 0xe8b37a).lineBetween(sw.x, sw.y + 1, se.x, se.y + 1);
    for (const x of [180, 390, 765, 1155, 1530, 1740]) {
      g.fillStyle(0x573d35).fillRoundedRect(x - 29, 151, 67, 143, 7);
      g.fillStyle(0xb48a60).fillRoundedRect(x - 36, 143, 65, 143, 6);
      g.fillStyle(0xdaa571)
        .fillRect(x - 41, 152, 74, 12)
        .fillRect(x - 39, 269, 70, 15);
      g.fillStyle(0x855b44).fillTriangle(x - 13, 211, x + 17, 211, x + 2, 238);
      if (x === 180 || x === 1740 || x === 765 || x === 1155) {
        g.fillStyle(0xffad49, 0.13)
          .fillCircle(x - 4, 199, 66)
          .fillCircle(x - 4, 199, 45);
        g.fillStyle(0xe9803d).fillTriangle(
          x - 18,
          203,
          x + 12,
          204,
          x - 5,
          167,
        );
        g.fillStyle(0xffe38a).fillTriangle(x - 12, 207, x + 8, 207, x, 183);
      }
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
        tileFace(g, points, 0x695357);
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
        effect(tile.previousOwner >= 0 ? 480 : 380);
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
          shadow: this.add.ellipse(0, 0, 1, 1, 0x251727, 0.32).setDepth(1),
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
      a.shadow.setPosition(f.x, f.y).setSize(65 * f.scale, 20 * f.scale);
      a.pose
        .setFrame((p.avatar ?? p.id) * 6 + frame)
        .setPosition(f.x, f.y)
        .setScale(f.scale * 0.89 * (p.dash ? 1.1 : 1), f.scale * 0.89)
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
        .setPosition(f.x, f.y - 82 * f.scale)
        .setDepth(1200 + f.y * 0.2);
      a.trail.clear();
      if (p.dash) {
        const back = project(p.x - p.fx * 38, p.y - p.fy * 38);
        a.trail.lineStyle(6, color, 0.65).lineBetween(back.x, back.y, f.x, f.y);
        if (!a.dashing) effect(215);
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
