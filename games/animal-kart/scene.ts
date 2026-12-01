import Phaser from "phaser";
import { colors, type World } from "../../packages/shared/model";
import { effect, motorAudio, prefs } from "../../packages/shared/audio";
import { trackById } from "./tracks";
import { obstaclePoint } from "./index";
import { createTrackArt } from "./art";
import { kartRules } from "./config";

export class KartScene extends Phaser.Scene {
  private current?: World;
  private prev?: World;
  private arrival = 0;
  private art?: Phaser.GameObjects.Image;
  private fx!: Phaser.GameObjects.Graphics;
  private eventAt = -1;
  private impactAt = -1;
  private trapAt = -1;
  private motor?: ReturnType<typeof motorAudio>;
  private nextMotor = 0;
  private actors = new Map<
    number,
    { avatar: Phaser.GameObjects.Sprite; name: Phaser.GameObjects.Text }
  >();
  constructor() {
    super("animal-kart");
  }
  preload() {
    this.load.spritesheet("kart-animals", "/art/wrestlers.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
  }
  create() {
    this.cameras.main.setBackgroundColor("#161b2a");
    this.fx = this.add.graphics();
    this.motor = motorAudio();
    this.events.once("shutdown", () => this.motor?.stop());
  }
  snapshot(world: World) {
    this.prev = this.current;
    this.current = world;
    this.arrival = performance.now();
  }
  update() {
    const w = this.current,
      s = w?.kart;
    if (!w || !s || !this.fx) return;
    const now = performance.now();
    if (now >= this.nextMotor) {
      this.nextMotor = now + 100;
      const leading = s.cars[s.leader];
      this.motor?.set(
        now - this.arrival > 220 ? 0 : Math.abs(leading?.speed ?? 0),
      );
    }
    this.art ??= this.add
      .image(960, 540, createTrackArt(this.textures, trackById(s.map)))
      .setDepth(-1);
    const g = this.fx.clear(),
      blend = Math.min(1, (performance.now() - this.arrival) / 34);
    for (const p of s.pickups) {
      if (p.at > w.t) continue;
      if (p.kind === "coin") {
        g.fillStyle(0x172031, 0.5).fillEllipse(p.x + 4, p.y + 6, 28, 20);
        g.fillStyle(0xf0ad3f).fillCircle(p.x, p.y, 11);
        g.lineStyle(2, 0xffeda1, 1).strokeCircle(p.x, p.y, 8);
      } else {
        g.fillStyle(0x64eedf, 0.25).fillCircle(p.x, p.y, 24);
        g.fillStyle(0x69e8e8).fillRoundedRect(p.x - 13, p.y - 13, 26, 26, 5);
        g.lineStyle(3, 0xd5fafe).strokeRoundedRect(
          p.x - 13,
          p.y - 13,
          26,
          26,
          5,
        );
        g.fillStyle(0x325b88).fillTriangle(
          p.x,
          p.y - 7,
          p.x + 7,
          p.y + 4,
          p.x - 7,
          p.y + 4,
        );
      }
    }
    for (const h of s.hazards) {
      g.fillStyle(
        h.kind === "banana"
          ? 0xf9d541
          : h.kind === "oil"
            ? 0x171b29
            : h.kind === "freeze"
              ? 0x98e6ff
              : 0xff916a,
        0.91,
      );
      g.fillEllipse(
        h.x,
        h.y,
        h.kind === "oil" ? 45 : 26,
        h.kind === "oil" ? 29 : 19,
      );
    }
    for (const trap of s.trackTraps ?? []) {
      const { x, y, radius, kind } = trap,
        warning = w.t < trap.warn;
      const tint =
        kind === "lightning" ? 0x92ddff : kind === "oil" ? 0xd689ff : 0xffae62;
      g.fillStyle(
        warning ? tint : kind === "oil" ? 0x221132 : tint,
        warning ? 0.18 : kind === "oil" ? 0.8 : 0.34,
      ).fillCircle(x, y, radius);
      g.lineStyle(warning ? 4 : 6, tint, warning ? 0.85 : 0.65).strokeCircle(
        x,
        y,
        radius,
      );
      if (warning)
        g.lineStyle(3, 0xfff0b2, 0.9).strokeCircle(
          x,
          y,
          radius * Math.max(0.18, (trap.warn - w.t) / 1.55),
        );
      else if (kind === "lightning")
        g.lineStyle(6, 0xd9f7ff, 0.95).strokePoints(
          [
            { x: x - 20, y: y - 63 },
            { x: x + 12, y: y - 27 },
            { x: x - 6, y: y - 13 },
            { x, y },
          ],
          false,
        );
      else if (kind === "rocks")
        for (let i = 0; i < 3; i++)
          g.fillStyle(0x8a5547).fillTriangle(
            x - 28 + i * 17,
            y + 12,
            x - 17 + i * 17,
            y - 13,
            x - 5 + i * 17,
            y + 8,
          );
      else
        g.lineStyle(3, 0xe9aaed, 0.7)
          .strokeEllipse(x - 8, y, 36, 18)
          .lineStyle(2, 0x75d7f6, 0.65)
          .strokeEllipse(x + 9, y + 5, 27, 13);
    }
    const obstacle = obstaclePoint(s.map, w.t);
    if (obstacle) {
      g.fillStyle(0x632d40, 0.8).fillCircle(...obstacle, 31);
      g.lineStyle(4, 0xffa15a).strokeCircle(...obstacle, 25);
      g.fillStyle(0xe96c50).fillCircle(...obstacle, 16);
    }
    const tags: { x: number; y: number; width: number }[] = [];
    for (const p of [...w.players].sort(
      (a, b) => s.cars[a.id].rank - s.cars[b.id].rank,
    )) {
      const car = s.cars[p.id];
      let actor = this.actors.get(p.id);
      if (!actor) {
        actor = {
          avatar: this.add
            .sprite(p.x, p.y, "kart-animals")
            .setFrame(((p.avatar ?? p.id) % 10) * 6)
            .setDisplaySize(48, 48)
            .setDepth(3),
          name: this.add
            .text(p.x, p.y, p.name, {
              fontFamily: "system-ui",
              fontSize: "19px",
              fontStyle: "bold",
              stroke: "#151a29",
              strokeThickness: 5,
            })
            .setOrigin(0.5, 1)
            .setDepth(4),
        };
        this.actors.set(p.id, actor);
      }
      const visible = !car.falling;
      actor.avatar.setVisible(visible);
      actor.name.setVisible(visible);
      if (!visible) continue;
      const old = this.prev?.players.find((v) => v.id === p.id) ?? p;
      const x = Phaser.Math.Linear(old.x, p.x, blend),
        groundY = Phaser.Math.Linear(old.y, p.y, blend),
        y =
          groundY -
          (car.air > w.t
            ? 23 * Math.sin(((car.air - w.t) / 0.6) * Math.PI)
            : 0),
        a = car.angle;
      const impactAge = w.t - (car.impact?.at ?? -1);
      if (car.impact && impactAge >= 0 && impactAge < 0.45) {
        const alpha = 1 - impactAge / 0.45;
        const tint = car.impact.kind.includes("Đóng băng")
          ? 0x9feaff
          : 0xffcc78;
        g.lineStyle(4, tint, alpha).strokeCircle(x, y, 19 + impactAge * 96);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + impactAge;
          g.fillStyle(tint, alpha).fillCircle(
            x + Math.cos(a) * (21 + impactAge * 92),
            y + Math.sin(a) * (21 + impactAge * 92),
            3.5,
          );
        }
      }
      const paint = parseInt(colors[p.id].slice(1), 16),
        c = Math.cos(a),
        d = Math.sin(a);
      const point = (forward: number, side: number) =>
        new Phaser.Math.Vector2(
          x + (c * forward - d * side) * 0.68,
          y + (d * forward + c * side) * 0.68,
        );
      g.fillStyle(0x101724, 0.65).fillEllipse(x + 5, groundY + 8, 46, 33);
      if (car.turbo > w.t) {
        for (const side of [-12, 12]) {
          const tail = point(-28, side),
            flame = point(-63 - Math.sin(w.t * 36 + p.id) * 8, side);
          g.lineStyle(10, 0x4bc4f6, 0.28).lineBetween(
            tail.x,
            tail.y,
            flame.x,
            flame.y,
          );
          g.lineStyle(4, 0xc2fcff, 0.86).lineBetween(
            tail.x,
            tail.y,
            flame.x,
            flame.y,
          );
        }
      }
      if (car.sliding) {
        const tint = car.drift >= kartRules.driftCharge ? 0xffd460 : 0xff9267;
        for (const side of [-15, 15]) {
          const wheel = point(-17, side);
          for (let j = 1; j <= 4; j++) {
            const spark = point(-20 - j * 6, side + Math.sin(w.t * 32 + j) * 9);
            g.lineStyle(3 - j * 0.4, tint, 0.66 - j * 0.12).lineBetween(
              wheel.x,
              wheel.y,
              spark.x,
              spark.y,
            );
          }
        }
      }
      if (car.turbo > w.t || car.sliding) {
        const color = car.sliding ? 0xffca62 : 0x94f8ff;
        for (let i = 0; i < 5; i++) {
          const track = point(-28 - i * 7, Math.sin(w.t * 14 + i) * 8);
          g.fillStyle(color, 0.42 - i * 0.065).fillCircle(
            track.x,
            track.y,
            (car.sliding ? 3 : 8) + i * 1.9,
          );
        }
      }
      for (const f of [-18, 16])
        for (const side of [-17, 17]) {
          const wheel = point(f, side);
          g.fillStyle(0x161e2a).fillCircle(wheel.x, wheel.y, 7);
          g.fillStyle(0x52697d).fillCircle(wheel.x, wheel.y, 3);
        }
      const shell = [
        point(29, -12),
        point(29, 12),
        point(11, 16),
        point(-25, 16),
        point(-28, 9),
        point(-28, -9),
        point(-25, -16),
        point(11, -16),
      ];
      g.fillStyle(paint).fillPoints(shell, true);
      g.lineStyle(3, 0x263044).strokePoints(shell, true);
      const nose = point(21, 0);
      g.fillStyle(0xfff1c9, 0.95).fillCircle(nose.x, nose.y, 5);
      if (car.drift >= kartRules.driftCharge && car.sliding) {
        const marker = point(-26, 0);
        g.lineStyle(3, 0xffe18e, 0.72).strokeCircle(marker.x, marker.y, 9);
      }
      if (car.shield || car.invulnerable > w.t)
        g.lineStyle(3, car.shield ? 0xb6fcff : 0xffd673, 0.68).strokeCircle(
          x,
          y,
          36,
        );
      actor.avatar
        .setPosition(x, y - 10)
        .setFlipX(c < 0)
        .setAlpha(p.online ? 1 : 0.5);
      const width = actor.name.width + 8;
      let label: { x: number; y: number; width: number } | undefined;
      for (const [dx, dy] of [
        [0, 0],
        [-35, -27],
        [35, -27],
        [-82, 0],
        [82, 0],
        [-95, -51],
        [95, -51],
        [0, -77],
        [-123, -25],
        [123, -25],
        [-165, 0],
        [165, 0],
      ]) {
        const tx = Phaser.Math.Clamp(x + dx, 12 + width / 2, 1908 - width / 2);
        const ty = Phaser.Math.Clamp(y - 30 + dy, 136, 1035);
        if (
          tags.every(
            (p) =>
              Math.abs(p.x - tx) >= (p.width + width) / 2 ||
              Math.abs(p.y - ty) >= 25,
          )
        ) {
          label = { x: tx, y: ty, width };
          break;
        }
      }
      actor.name.setVisible(!!label);
      if (label) {
        tags.push(label);
        actor.name.setPosition(label.x, label.y);
        if (Math.abs(label.x - x) > 7 || Math.abs(label.y - y + 30) > 7)
          g.lineStyle(1.5, paint, 0.62).lineBetween(
            x,
            y - 15,
            label.x,
            label.y,
          );
      }
    }
    if (s.event?.label === "Về đích!" && w.t - s.event.at < 1.05) {
      const driver = w.players.find((p) => p.id === s.event?.id);
      if (driver) {
        const age = Math.max(0, w.t - s.event.at);
        for (let i = 0; i < 20; i++) {
          const angle = i * 2.4;
          const reach = ((i % 5) + 4) * age * 18;
          g.fillStyle(
            i % 3 ? 0xffdc88 : 0xadfaf1,
            Math.max(0, 1 - age),
          ).fillRect(
            driver.x + Math.cos(angle) * reach,
            driver.y + Math.sin(angle) * reach - 25 * age,
            5,
            3,
          );
        }
      }
    }
    if (s.trackAlert && s.trackAlert.at !== this.trapAt) {
      this.trapAt = s.trackAlert.at;
      if (w.t - this.trapAt < 0.45) effect(245);
    }
    const newestImpact = Object.values(s.cars)
      .map((c) => c.impact)
      .filter((v) => v !== undefined)
      .sort((a, b) => b.at - a.at)[0];
    if (
      newestImpact &&
      newestImpact.at !== this.impactAt &&
      w.t - newestImpact.at < 0.18
    ) {
      this.impactAt = newestImpact.at;
      effect(newestImpact.force > 0.55 ? 135 : 205);
      if (prefs.shake && newestImpact.force > 0.55)
        this.cameras.main.shake(95, 0.0019);
    }
    if (s.event && s.event.at !== this.eventAt) {
      this.eventAt = s.event.at;
      effect(
        s.event.label === "Trúng vật phẩm"
          ? 170
          : s.event.label === "Về đích!"
            ? 730
            : 480,
      );
    }
  }
}
