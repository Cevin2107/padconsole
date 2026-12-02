import Phaser from "phaser";
import { colors, type World } from "../../packages/shared/model";
import { sound, prefs } from "../../packages/shared/audio";
import { paintTent, paintVenue } from "./art";
import { baseRadius, powerLooks, supplyTimes, type Kind } from "./index";

const palettes: Record<Kind, [number, number, string]> = {
  small: [0xe74c65, 0xffe3a4, ""], premium: [0x368cce, 0xefffff, "★"],
  gold: [0xffc54f, 0xfff6bd, "★"], giant: [0xef78ac, 0xffedac, "✦"], mystery: [0x8a64cc, 0xdce2ff, "?"],
};
export class GiftScene extends Phaser.Scene {
  private world?: World;
  private previous?: World;
  private landed = 0;
  private artKey = "";
  private g?: Phaser.GameObjects.Graphics;
  private bases?: Phaser.GameObjects.Graphics;
  private foreground?: Phaser.GameObjects.Graphics;
  private actors = new Map<number, { sprite: Phaser.GameObjects.Sprite; label: Phaser.GameObjects.Text; sign: Phaser.GameObjects.Text }>();
  private event = -1;
  private supplyWave = 0;
  private powerLabels = new Map<number, Phaser.GameObjects.Text>();
  constructor() { super("gift-thief"); }
  preload() { this.load.spritesheet("gift-animals", "/art/wrestlers.png", { frameWidth: 128, frameHeight: 128 }); }
  create() {
    this.bases = this.add.graphics().setDepth(2);
    this.g = this.add.graphics().setDepth(4);
    this.foreground = this.add.graphics().setDepth(7);
  }
  snapshot(world: World) { this.previous = this.world; this.world = world; this.landed = performance.now(); }
  update(time: number) {
    const world = this.world, s = world?.gift, g = this.g;
    const foreground = this.foreground, bases = this.bases;
    if (!world || !s || !g || !foreground || !bases) return;
    if (!this.artKey) {
      this.artKey = "gift-floor";
      const texture = this.textures.createCanvas(this.artKey, 1920, 1080)!;
      paintVenue(texture.context, s.map, s.width, s.height);
      texture.refresh();
      this.add.image(960, 540, this.artKey);
      for (const p of world.players) {
        const home = s.runners[p.id].base;
        const key = "gift-tent-" + p.id;
        const canvas = this.textures.createCanvas(key, 220, 170)!;
        paintTent(canvas.context, colors[p.id % colors.length]);
        canvas.refresh();
        this.add.image(960 + home.x + Math.sign(home.x) * 40, 563 + home.y - 41, key)
          .setDisplaySize(171, 132).setFlipX(home.x > 0).setDepth(3);
      }
    }
    g.clear();
    bases.clear();
    foreground.clear();
    const parcel = (x: number, y: number, kind: Kind, scale = 1, layer = g) => {
      const g = layer;
      const [box, ribbon, mark] = palettes[kind], w = (kind === "giant" ? 31 : 23) * scale, h = w * .86;
      g.fillStyle(0x141b36, .25).fillEllipse(x + 4, y + 10, w * 2, h * 1.35);
      if (kind === "gold" || kind === "giant") g.fillStyle(0xffe397, .24).fillCircle(x, y, w * 1.32);
      g.fillStyle(Phaser.Display.Color.IntegerToColor(box).darken(32).color).fillRoundedRect(x - w, y - h * .5, 2 * w, h * 1.55, 5);
      g.fillStyle(box).fillRoundedRect(x - w - 3, y - h, 2 * w + 6, h * .8, 5);
      g.fillStyle(ribbon).fillRect(x - w * .2, y - h, w * .4, 2 * h).fillEllipse(x - w * .31, y - h, w * .59, h * .44).fillEllipse(x + w * .31, y - h, w * .59, h * .44);
      if (mark) {
        g.lineStyle(2, ribbon).strokeCircle(x + w * .56, y + h * .34, w * .17);
        if (kind !== "mystery") g.fillCircle(x + w * .56, y + h * .34, w * .09);
      }
    };
    for (const p of world.players) {
      const r = s.runners[p.id], x = 960 + r.base.x, y = 563 + r.base.y;
      const color = Phaser.Display.Color.HexStringToColor(colors[p.id % colors.length]).color;
      bases.fillStyle(0x18233e, .44).fillEllipse(x + 5, y + 17, 175, 130);
      bases.fillStyle(0x20294c, .82).fillEllipse(x, y, baseRadius * 2, 125);
      bases.fillStyle(color, .32).fillEllipse(x, y, 134, 101);
      bases.lineStyle(5, r.alert > world.t && prefs.flash ? 0xff5770 : color, 1).strokeEllipse(x, y, baseRadius * 2, 125);
      g.fillStyle(color).fillTriangle(x + 53, y - 53, x + 53, y - 26, x + 81, y - 45);
      g.lineStyle(4, 0xf6deb7).lineBetween(x + 52, y - 53, x + 52, y - 10);
      if (r.lock > world.t) g.lineStyle(3, 0xffffcd, .8).strokeEllipse(x, y, 166, 136);
      r.stock.slice(-12).forEach((gift, i) => parcel(x + ((i % 4) - 1.5) * 26, y + 15 - Math.floor(i / 4) * 13, gift.kind, .55));
    }
    for (const gift of s.ground) parcel(gift.x + 960, gift.y + 563 + Math.sin(time / 370 + gift.id) * 3, gift.kind, .82);
    if (s.supply.wave !== this.supplyWave) {
      this.supplyWave = s.supply.wave;
      sound("alert");
    }
    for (const [id, label] of this.powerLabels)
      if (!s.powers.some(p => p.id === id)) {
        label.destroy();
        this.powerLabels.delete(id);
      }
    for (const beacon of s.supply.beacons) {
      const x = beacon.x + 960, y = beacon.y + 563, pulse = (Math.sin(time / 165) + 1) / 2;
      const { color } = powerLooks[beacon.kind];
      g.fillStyle(color, .25 + .15 * pulse).fillEllipse(x, y, 82, 48);
      g.lineStyle(3, color, .75 + .25 * pulse).strokeEllipse(x, y, 78 + pulse * 10, 48 + pulse * 7);
      g.fillStyle(0xfff6d1, .75).fillTriangle(x - 8, y - 36, x + 8, y - 36, x, y - 21);
    }
    for (const item of s.powers) {
      const x = item.x + 960, floor = item.y + 563, y = floor - 29 + Math.sin(time / 260 + item.id) * 7;
      const { color, mark } = powerLooks[item.kind];
      const fall = Math.min(1, Math.max(0, (world.t - supplyTimes[s.supply.wave - 1]) / .45));
      const orb = y - (1 - fall) * 45;
      g.fillStyle(color, .25).fillEllipse(x, floor, 75, 40);
      g.lineStyle(3, color, .9).strokeEllipse(x, floor, 68, 37);
      for (let i = 0; i < 6; i++) g.fillStyle(color, .11).fillCircle(x, orb, 54 - i * 4);
      g.fillStyle(0x1c244f, .92).fillCircle(x, orb, 24);
      g.lineStyle(3, color, 1).strokeCircle(x, orb, 24);
      g.fillStyle(0xffffff, .9).fillCircle(x - 10, orb - 11, 4);
      for (let i = 0; i < 5; i++) {
        const a = time / 320 + (i * Math.PI * 2) / 5;
        g.fillStyle(color, .85).fillCircle(x + Math.cos(a) * 38, orb + Math.sin(a) * 34, 2 + i % 2);
      }
      let label = this.powerLabels.get(item.id);
      if (!label) {
        label = this.add.text(x, orb, mark, { fontFamily: "system-ui", fontSize: "30px", color: "#fff4da", fontStyle: "bold" }).setOrigin(.5).setDepth(4.5);
        this.powerLabels.set(item.id, label);
      }
      label.setPosition(x, orb);
    }
    const blend = Math.min(1, (performance.now() - this.landed) / 34);
    for (const p of world.players) {
      const r = s.runners[p.id], prev = this.previous?.players.find(q => q.id === p.id);
      const x = 960 + Phaser.Math.Linear(prev?.x ?? p.x, p.x, blend);
      const y = 563 + Phaser.Math.Linear(prev?.y ?? p.y, p.y, blend);
      const moving = Math.hypot(p.vx, p.vy) > 20;
      const color = Phaser.Display.Color.HexStringToColor(colors[p.id % colors.length]).color;
      g.fillStyle(0x0b1230, .45).fillEllipse(x + 7, y + 12, 80, 41);
      g.lineStyle(3, color).strokeEllipse(x, y + 7, 68, 39);
      if (p.dash) for (let i = 1; i < 5; i++) g.fillStyle(color, .35 / i).fillEllipse(x - p.fx * i * 19, y - p.fy * i * 19, 48, 29);
      let actor = this.actors.get(p.id);
      if (!actor) {
        const style = { fontFamily: "system-ui", fontSize: "23px", color: "#ffffff", stroke: "#15233f", strokeThickness: 6, fontStyle: "bold" };
        actor = { sprite: this.add.sprite(x, y, "gift-animals"), label: this.add.text(x, y, p.name, style).setOrigin(.5), sign: this.add.text(0, 0, "", style).setOrigin(.5).setDepth(9) };
        this.actors.set(p.id, actor);
      }
      const stunned = r.stun > world.t;
      actor.sprite.setPosition(x, y - 23 - (moving ? Math.abs(Math.sin(time / 85)) * 7 : 0)).setDepth(5 + y / 2200).setDisplaySize(106, 106)
        .setFrame(((p.avatar ?? p.id) % 10) * 6 + (stunned ? 4 : moving ? 1 + Math.floor(time / 100) % 3 : 0))
        .setAngle(stunned ? Math.sin(time / 36) * 17 : 0).setFlipX(p.fx < -.1).setAlpha(p.online ? 1 : .55);
      actor.label.setPosition(x, y + 37).setDepth(8);
      actor.sign.setPosition(960 + r.base.x, 563 + r.base.y + 49).setText(p.name + " · " + p.score);
      foreground.fillStyle(0xd63f65).fillTriangle(x - 26, y - 55, x + 5, y - 88, x + 28, y - 55);
      foreground.fillStyle(0xfff4e5).fillRoundedRect(x - 26, y - 58, 54, 8, 4).fillCircle(x + 5, y - 87, 6);
      r.hand.forEach((gift, i) => parcel(x + 30, y - 17 - i * 20, gift.kind, .63, foreground));
    }
    if (s.event && world.t - s.event.at < .62) {
      const e = s.event, d = (world.t - e.at) / .62;
      if (e.id !== this.event) {
        this.event = e.id;
        sound(({ pick: "pickup", deposit: "score", steal: "alert", punch: "impact", gold: "score" } as const)[e.kind]);
        if (e.kind === "punch" && prefs.shake) this.cameras.main.shake(95, .0025);
      }
      for (let i = 0; i < 10; i++) {
        const a = i * Math.PI / 5;
        foreground.fillStyle(i % 2 ? 0xffe4a1 : 0xff6d8e, 1 - d).fillCircle(960 + e.x + Math.cos(a) * d * 95, 563 + e.y + Math.sin(a) * d * 75, 3 + (i % 3));
      }
    }
  }
}

