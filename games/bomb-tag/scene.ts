import Phaser from "phaser";
import { colors, type World } from "../../packages/shared/model";
import { sound, prefs } from "../../packages/shared/audio";
import { tagRules } from "./index";
import { createTagFloor, floorWidth, floorHeight } from "./floor";
import { createTagFactory } from "./factory";

export class BombTagScene extends Phaser.Scene {
  private world?: World;
  private prev?: World;
  private arrival = 0;
  private deck!: Phaser.GameObjects.Image;
  private field!: Phaser.GameObjects.Graphics;
  private actors = new Map<
    number,
    { sprite: Phaser.GameObjects.Sprite; name: Phaser.GameObjects.Text }
  >();
  private bomb!: Phaser.GameObjects.Graphics;
  private eventAt = -1;
  constructor() {
    super("bomb-tag");
  }
  preload() {
    this.load.spritesheet("tag-animals", "/art/wrestlers.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
  }
  create() {
    this.cameras.main.setBackgroundColor("#101826");
    this.add.image(960, 540, createTagFactory(this.textures)).setDepth(-2);
    this.deck = this.add
      .image(960, 570, createTagFloor(this.textures))
      .setDepth(-1);
    this.field = this.add.graphics();
    this.bomb = this.add.graphics().setDepth(5);
  }
  snapshot(world: World) {
    this.prev = this.world;
    this.world = world;
    this.arrival = performance.now();
  }
  update() {
    const w = this.world,
      s = w?.tag;
    if (!w || !s || !this.field) return;
    const g = this.field.clear();
    this.deck.setDisplaySize(floorWidth * s.scale, floorHeight * s.scale);
    if (s.shrinkAt > w.t && s.scale > s.targetScale)
      g.lineStyle(7, 0xffbd67, 0.95).strokeRoundedRect(
        960 - tagRules.x * s.targetScale,
        570 - tagRules.y * s.targetScale,
        2 * tagRules.x * s.targetScale,
        2 * tagRules.y * s.targetScale,
        25,
      );
    if (w.holder >= 0 && s.expires - w.t < 5) {
      const glow = prefs.flash ? 0.28 + 0.08 * Math.sin(w.t * 8) : 0.34;
      for (let i = 0; i < 3; i++) {
        const width = tagRules.x * s.scale * 2 + i * 13;
        const height = tagRules.y * s.scale * 2 + i * 13;
        g.lineStyle(7, 0xff7759, glow * (1 - i * 0.26)).strokeRoundedRect(
          960 - width / 2,
          570 - height / 2,
          width,
          height,
          28,
        );
      }
    }
    const blend = Math.min(1, (performance.now() - this.arrival) / 34);
    this.bomb.clear();
    for (const p of w.players) {
      let actor = this.actors.get(p.id);
      if (!actor) {
        actor = {
          sprite: this.add.sprite(0, 0, "tag-animals").setDepth(2),
          name: this.add
            .text(0, 0, p.name, {
              color: "#fff",
              fontFamily: "system-ui",
              fontSize: "23px",
              fontStyle: "bold",
              stroke: "#111025",
              strokeThickness: 5,
            })
            .setOrigin(0.5, 0)
            .setDepth(3),
        };
        this.actors.set(p.id, actor);
      }
      actor.sprite.setVisible(p.alive);
      actor.name.setVisible(p.alive);
      if (!p.alive) continue;
      const old = this.prev?.players.find((v) => v.id === p.id) ?? p;
      const px = 960 + Phaser.Math.Linear(old.x, p.x, blend),
        py = 570 + Phaser.Math.Linear(old.y, p.y, blend);
      const color = parseInt(colors[p.id].slice(1), 16),
        carrying = p.id === w.holder;
      const running = Math.hypot(p.vx, p.vy) > 20;
      g.fillStyle(0x090919, 0.7).fillEllipse(px + 5, py + 19, 60, 19);
      g.lineStyle(
        carrying ? 7 : 3,
        carrying ? 0xff525d : color,
        carrying
          ? 0.62 + 0.36 * Math.sin(w.t * (s.expires - w.t <= 5 ? 20 : 8))
          : 0.83,
      ).strokeCircle(px, py, carrying ? 38 : 29);
      if (p.dash > 0)
        g.lineStyle(12, color, 0.38).lineBetween(
          px - p.fx * 93,
          py - p.fy * 93,
          px,
          py,
        );
      const frame =
        p.dash > 0
          ? 4
          : running
            ? 2 + (Math.floor(w.t * 12) % 2)
            : Math.floor(w.t * 2) % 2;
      actor.sprite
        .setFrame(((p.avatar ?? p.id) % 10) * 6 + frame)
        .setPosition(px, py - 9)
        .setDisplaySize(84, 84)
        .setFlipX(p.fx < -0.1)
        .setAlpha(p.online ? 1 : 0.56);
      actor.name.setPosition(px, py + 30).setColor(colors[p.id]);
      if (carrying) {
        const display = this.bomb,
          y = py - 57,
          critical = s.expires - w.t < 5;
        const heat = critical ? 0xff7860 : 0xffcb72;
        display.fillStyle(heat, 0.19).fillCircle(px, y, 29);
        display.fillStyle(0x242335).fillRoundedRect(px - 18, y - 15, 36, 29, 8);
        display
          .lineStyle(2, heat, 0.9)
          .strokeRoundedRect(px - 18, y - 15, 36, 29, 8);
        for (const offset of [-10, 0, 10])
          display
            .fillStyle(heat, 0.92)
            .fillRoundedRect(px + offset - 3, y - 8, 6, 16, 2);
        display
          .lineStyle(3, 0xf5dd9f)
          .lineBetween(px + 11, y - 15, px + 20, y - 23);
        display
          .fillStyle(heat)
          .fillCircle(px + 20, y - 23, 3 + Math.sin(w.t * 14) * 1.1);
      }
    }
    const event = s.event;
    if (!event || w.t - event.at > 0.55) return;
    const elapsed = Math.min(1, (w.t - event.at + blend * 0.03) / 0.55),
      bx = 960 + event.x,
      by = 570 + event.y;
    if (event.at !== this.eventAt) {
      this.eventAt = event.at;
      sound(event.kind === "out" ? "failure" : "alert");
      if (event.kind === "out" && prefs.shake)
        this.cameras.main.shake(150, 0.003);
    }
    if (event.kind === "pass") {
      const to = w.players.find((p) => p.id === event.to)!;
      if (!to) return;
      const tx = 960 + to.x,
        ty = 570 + to.y;
      const arc = Array.from({ length: 13 }, (_, i) => {
        const ratio = i / 12;
        return {
          x: Phaser.Math.Linear(bx, tx, ratio),
          y: Phaser.Math.Linear(by, ty, ratio) - Math.sin(ratio * Math.PI) * 31,
        };
      });
      g.lineStyle(10, 0xfd754a, 0.26 * (1 - elapsed)).strokePoints(arc);
      g.lineStyle(3, 0xffd789, 0.95 * (1 - elapsed)).strokePoints(arc);
      const spark = arc[Math.min(12, Math.floor(elapsed * 21))];
      g.fillStyle(0xfff4bb, 1 - elapsed).fillCircle(spark.x, spark.y, 7);
    } else {
      const fade = 1 - elapsed;
      g.fillStyle(0x1b1424, fade * 0.44).fillEllipse(
        bx,
        by + 5,
        87 + elapsed * 90,
        42 + elapsed * 45,
      );
      g.lineStyle(8 * fade + 1, 0xffaa62, fade * 0.83).strokeCircle(
        bx,
        by,
        20 + elapsed * 144,
      );
      g.lineStyle(3, 0xffe5a2, fade * 0.7).strokeCircle(
        bx,
        by,
        8 + elapsed * 106,
      );
      if (prefs.flash)
        g.fillStyle(0xffe58e, fade ** 3 * 0.68).fillCircle(
          bx,
          by,
          28 + elapsed * 63,
        );
      for (let i = 0; i < 23; i++) {
        const angle = i * 2.4,
          distance = elapsed * (54 + (i % 5) * 13);
        g.fillStyle(
          i % 3 === 0 ? 0xaaa3bf : 0xffa34f,
          (1 - elapsed) * 0.86,
        ).fillCircle(
          bx + Math.cos(angle) * distance,
          by + Math.sin(angle) * distance,
          5 + (i % 4) * 4,
        );
      }
    }
  }
}
