import Phaser from "phaser";
import type { World } from "../../packages/shared/model";
import { effect, prefs } from "../../packages/shared/audio";
import { footballRules, teamColors } from "./config";
import { fieldSkills } from "./index";
import { stadiumArt, viewX, viewY } from "./art";

export class FootballScene extends Phaser.Scene {
  private w?: World;
  private prev?: World;
  private arrived = 0;
  private terrain?: Phaser.GameObjects.Image;
  private fx!: Phaser.GameObjects.Graphics;
  private eventAt = -1;
  private actors = new Map<
    number,
    { sprite: Phaser.GameObjects.Sprite; name: Phaser.GameObjects.Text }
  >();
  constructor() {
    super("animal-football");
  }
  preload() {
    this.load.spritesheet("football-animals", "/art/wrestlers.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
  }
  create() {
    this.cameras.main.setBackgroundColor("#192638");
    this.fx = this.add.graphics();
  }
  snapshot(w: World) {
    this.prev = this.w;
    this.w = w;
    this.arrived = performance.now();
  }
  update() {
    const w = this.w,
      f = w?.football;
    if (!w || !f || !this.fx) return;
    this.terrain ??= this.add
      .image(960, 540, stadiumArt(this.textures, f))
      .setDepth(-1);
    const g = this.fx.clear(),
      blend = Math.min(1, (performance.now() - this.arrived) / 34),
      renderTime = w.t + blend / 30;
    const replay =
      f.replay && f.replayAt <= renderTime && f.celebration > renderTime
        ? f.replay[
            Math.min(
              f.replay.length - 1,
              Math.floor(((renderTime - f.replayAt) / 3) * f.replay.length),
            )
          ]
        : undefined;
    const flash =
      f.celebration && f.event && renderTime - f.event.at < 1.85
        ? 1 - (renderTime - f.event.at) / 1.85
        : 0;
    const zoom = prefs.shake ? 1 + flash * 0.025 : 1;
    this.cameras.main.setZoom(zoom);
    this.cameras.main.setScroll(
      (f.event?.team === 0 ? 1 : -1) * (zoom - 1) * 700,
      0,
    );
    for (const side of [-1, 1]) {
      const edge = viewX + side * f.x,
        t = viewY + f.goalY - f.goal,
        h = f.goal * 2;
      const x = side < 0 ? edge - 53 : edge;
      g.fillStyle(0x12262d, 0.38).fillRect(x - 3, t + 8, 59, h);
      g.fillStyle(0xeef7f0, 0.26).fillRect(x, t, 53, h);
      const pulse =
        flash && f.event?.team === (side > 0 ? 0 : 1)
          ? Math.sin(renderTime * 50) * flash * 8
          : 0;
      for (let y = 10; y < h; y += 14)
        g.lineStyle(1, 0xffffff, 0.45).lineBetween(
          edge,
          t + y,
          edge + side * (53 + pulse),
          t + y + 2,
        );
      for (let i = 1; i <= 3; i++)
        g.lineStyle(1, 0xffffff, 0.55).lineBetween(
          edge + side * i * 13,
          t,
          edge + side * i * 13,
          t + h,
        );
      g.lineStyle(5, 0xfff8e8, 0.95).strokeRect(x, t, 53, h);
      g.fillStyle(0xfff9eb)
        .fillCircle(edge, t, 7)
        .fillCircle(edge, t + h, 7);
    }
    const labels: { x: number; y: number; w: number }[] = [];
    for (const p of w.players) {
      const info = f.players[p.id];
      let actor = this.actors.get(p.id);
      if (!actor) {
        const sprite = this.add
          .sprite(0, 0, "football-animals")
          .setDisplaySize(91, 91)
          .setDepth(2);
        const name = this.add
          .text(0, 0, p.name, {
            fontFamily: "system-ui",
            fontSize: "22px",
            fontStyle: "bold",
            stroke: "#172737",
            strokeThickness: 6,
          })
          .setOrigin(0.5, 1)
          .setDepth(3);
        actor = { sprite, name };
        this.actors.set(p.id, actor);
      }
      const old = this.prev?.players.find((v) => v.id === p.id) ?? p,
        ghost = replay?.players.find((v) => v.id === p.id);
      const x = viewX + (ghost?.x ?? Phaser.Math.Linear(old.x, p.x, blend)),
        y = viewY + (ghost?.y ?? Phaser.Math.Linear(old.y, p.y, blend));
      const color = parseInt(teamColors[info.team].slice(1), 16);
      const speed = Math.hypot(p.vx, p.vy),
        moving = speed > 35;
      const frame = info.tackle
        ? 4
        : moving
          ? 2 + (Math.floor(renderTime * 11) % 2)
          : Math.floor(renderTime * 3) % 2;
      g.fillStyle(0x213742, 0.36).fillEllipse(x + 8, y + 10, 68, 29);
      g.fillStyle(color, 0.45).fillEllipse(x, y + 8, 63, 28);
      g.lineStyle(5, color).strokeEllipse(x, y + 8, 63, 28);
      if (speed > 290)
        for (let i = 0; i < 3; i++)
          g.fillStyle(0xe9eba5, 0.4 - i * 0.1).fillCircle(
            x - p.fx * (31 + i * 13),
            y - p.fy * (31 + i * 12) + 8,
            9 - i * 2,
          );
      const celebrate =
        flash && info.team === f.event?.team
          ? Math.abs(Math.sin(renderTime * 14)) * 22
          : 0;
      actor.sprite
        .setPosition(x, y - 13 - celebrate)
        .setFrame(((p.avatar ?? p.id) % 10) * 6 + frame)
        .setFlipX(p.fx < 0)
        .setAlpha(p.online ? 1 : 0.55);
      const width = actor.name.width + 8;
      const textY = y - 43 - celebrate;
      let label: { x: number; y: number; w: number } | undefined;
      for (const [dx, dy] of [
        [0, 0],
        [-37, -31],
        [37, -31],
        [-84, 1],
        [84, 1],
        [0, -61],
        [-105, -33],
        [105, -33],
        [-155, 0],
        [155, 0],
      ]) {
        const px = Phaser.Math.Clamp(x + dx, width / 2, 1920 - width / 2),
          py = Math.max(104, textY + dy);
        if (
          labels.every(
            (l) =>
              Math.abs(l.y - py) > 24 || Math.abs(l.x - px) > (l.w + width) / 2,
          )
        ) {
          label = { x: px, y: py, w: width };
          break;
        }
      }
      actor.name.setVisible(!!label);
      if (label) {
        labels.push(label);
        actor.name.setPosition(label.x, label.y);
        if (Math.abs(label.x - x) > 8 || Math.abs(label.y - textY) > 8)
          g.lineStyle(1, color, 0.8).lineBetween(x, y - 22, label.x, label.y);
      }
      if (info.charge > 0) {
        g.fillStyle(0x172638).fillRoundedRect(x - 35, y - 39, 70, 8, 4);
        g.fillStyle(0xffd166).fillRoundedRect(
          x - 35,
          y - 39,
          70 * (info.charge / footballRules.charge),
          8,
          4,
        );
      }
      if (info.call > w.t)
        g.lineStyle(2, color, 0.72).strokeCircle(x, y + 5, 39);
      const aura =
        info.skillBoost === -1
          ? fieldSkills.strike.color
          : (info.skillBoost ?? 0) > renderTime
            ? fieldSkills.burst.color
            : (info.skillReach ?? 0) > renderTime
              ? fieldSkills.raid.color
              : undefined;
      if (aura !== undefined)
        g.lineStyle(5, aura, 0.8).strokeCircle(
          x,
          y,
          35 + Math.sin(renderTime * 14) * 3,
        );
      if (f.balls.some((b) => b.owner === p.id))
        g.fillStyle(0xffd166).fillTriangle(
          x - 6,
          y - 65,
          x + 6,
          y - 65,
          x,
          y - 57,
        );
    }
    if (!replay)
      for (const drop of f.skillDrops ?? []) {
        const x = viewX + drop.x,
          y = viewY + drop.y,
          skill = fieldSkills[drop.kind];
        const pulse = Math.sin(renderTime * 6 + x) * 3;
        g.fillStyle(skill.color, 0.19).fillCircle(x, y, 30 + pulse);
        g.lineStyle(3, skill.color, 0.85).strokeCircle(x, y, 25 + pulse);
        g.fillStyle(0x172436, 0.94).fillCircle(x, y, 18);
        if (drop.kind === "strike") {
          g.fillStyle(skill.color).fillPoints(
            [
              { x: x + 2, y: y - 13 },
              { x: x - 9, y: y + 1 },
              { x: x - 1, y: y + 1 },
              { x: x - 4, y: y + 13 },
              { x: x + 10, y: y - 3 },
              { x: x + 2, y: y - 3 },
            ],
            true,
          );
        } else if (drop.kind === "burst") {
          for (const offset of [-7, 3])
            g.lineStyle(3, skill.color).strokePoints(
              [
                { x: x + offset, y: y - 6 },
                { x: x + offset + 6, y },
                { x: x + offset, y: y + 6 },
              ],
              false,
            );
        } else {
          g.lineStyle(3, skill.color)
            .strokeCircle(x, y, 10)
            .strokeCircle(x, y, 6);
        }
        g.fillStyle(0xffffff, 0.9).fillCircle(x, y, 3);
      }
    (replay?.balls ?? f.balls).forEach((b, i) => {
      const old = this.prev?.football?.balls[i] ?? b;
      const x = viewX + (replay ? b.x : Phaser.Math.Linear(old.x, b.x, blend)),
        y = viewY + (replay ? b.y : Phaser.Math.Linear(old.y, b.y, blend));
      const velocity = f.balls[i];
      if (velocity && Math.hypot(velocity.vx, velocity.vy) > 460)
        g.lineStyle(5, 0xfff1bd, 0.5).lineBetween(
          x,
          y,
          x - velocity.vx * 0.07,
          y - velocity.vy * 0.07,
        );
      g.fillStyle(0x172737, 0.42).fillEllipse(x + 4, y + 8, b.r * 2, 15);
      g.fillStyle(0xfffbed).fillCircle(x, y, b.r);
      g.lineStyle(2, 0x23394b).strokeCircle(x, y, b.r);
      g.fillStyle(0x263d51)
        .fillCircle(x - 2, y - 2, b.r * 0.37)
        .fillCircle(x + b.r * 0.7, y + 3, b.r * 0.19);
    });
    if (f.event && f.event.at !== this.eventAt) {
      this.eventAt = f.event.at;
      effect(
        f.celebration ? 680 : f.event.label === "PERFECT SHOT!" ? 790 : 365,
      );
      if (f.celebration && prefs.shake) this.cameras.main.shake(160, 0.002);
    }
    if (flash)
      for (let i = 0; i < 42; i++) {
        const a = i * 2.4,
          d = (1 - flash) * (120 + (i % 9) * 23),
          x =
            viewX +
            (f.event?.team === 0 ? 1 : -1) * f.x * 0.82 +
            Math.cos(a) * d,
          y = viewY + Math.sin(a) * d;
        g.fillStyle(
          i % 2
            ? 0xffd166
            : parseInt(teamColors[f.event?.team ?? 0].slice(1), 16),
          flash,
        ).fillRect(x, y, 9, 5);
      }
  }
}
