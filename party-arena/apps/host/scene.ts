import Phaser from "phaser";
import {
  animals,
  colors,
  type World,
  type GameId,
} from "../../packages/shared/model";
import { effect, prefs } from "../../packages/shared/audio";
type Artwork = {
  id: GameId;
  theme: string;
  draw: (g: Phaser.GameObjects.Graphics, w: World) => string;
};
const art = Object.values(
  import.meta.glob<Artwork>("../../games/*/scene.ts", { eager: true }),
);
export class ArenaScene extends Phaser.Scene {
  prev?: World;
  world?: World;
  arrival = 0;
  private field!: Phaser.GameObjects.Graphics;
  private actors = new Map<
    number,
    {
      face: Phaser.GameObjects.Image;
      label: Phaser.GameObjects.Text;
      shadow: Phaser.GameObjects.Ellipse;
    }
  >();
  private items: Phaser.GameObjects.Image[] = [];
  private ready = false;
  private props: Phaser.GameObjects.Image[] = [];
  private benchmark = new URLSearchParams(location.search).has("benchmark");
  private caption!: Phaser.GameObjects.Text;
  private style: Artwork | undefined;
  constructor(readonly mode: GameId) {
    super("arena-" + mode);
  }
  snapshot(w: World) {
    this.prev = this.world;
    this.world = w;
    this.arrival = performance.now();
  }
  preload() {
    this.load.spritesheet("wrestlers", "/art/wrestlers.png", {
      frameWidth: 128,
      frameHeight: 128,
    });
    for (const id of [
      ...animals,
      "1f6e1",
      "26a1",
      "1faa8",
      "1f451",
      "1f48e",
      "1f334",
      "1f3d4",
      "1f30b",
      "1f4a3",
      "26bd",
      "1f344",
      "1f3d0",
      "1f699",
      "1f69c",
    ])
      this.load.svg(id, "/art/" + id + ".svg", { width: 128, height: 128 });
  }
  create() {
    this.ready = true;
    this.field = this.add.graphics().setDepth(-2);
    this.style = art.find((x) => x.id === this.mode);
    this.caption = this.add
      .text(960, 1020, "", {
        fontSize: "32px",
        color: "#fff",
        backgroundColor: "#203942",
        padding: { x: 16, y: 6 },
      })
      .setDepth(5)
      .setOrigin(0.5);
    if (this.mode === "color") return;
    for (let i = 0; i < 28; i++) {
      const x = (i * 317) % 1920,
        y = (i * 193) % 1080;
      this.add.ellipse(x, y, 48 + (i % 4) * 25, 8, 0xb3f7fb, 0.16).setDepth(-3);
    }
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        x = 960 + Math.cos(a) * 650,
        y = 540 + Math.sin(a) * 475;
      this.add.ellipse(x, y + 18, 108, 32, 0x113f58, 0.5).setDepth(-3);
      this.add
        .image(
          x,
          y - 15,
          this.mode === "crown"
            ? "1f3d4"
            : this.mode === "treasure"
              ? "1f334"
              : this.world?.map === "Miệng núi lửa"
                ? "1f30b"
                : this.world?.map === "Sông băng"
                  ? "1f3d4"
                  : "1f334",
        )
        .setScale(0.75)
        .setDepth(-3);
    }
  }
  burst(x: number, y: number) {
    effect(150);
    if (prefs.shake) this.cameras.main.shake(90, 0.002);
    for (let i = 0; i < 7; i++) {
      const a = (i * 2 * Math.PI) / 7,
        s = this.add.star(x, y, 5, 3, 9, 0xffdf76).setDepth(5);
      this.tweens.add({
        targets: s,
        x: x + Math.cos(a) * 55,
        y: y + Math.sin(a) * 55,
        alpha: 0,
        scale: 0.2,
        duration: 310,
        onComplete: () => s.destroy(),
      });
    }
  }
  update() {
    const w = this.world;
    if (!w || !this.ready) return;
    const blend = Phaser.Math.Clamp(
        (performance.now() - this.arrival) / (1000 / 30),
        0,
        1,
      ),
      g = this.field;
    const ice = w.map === "Sông băng",
      fire = w.map === "Miệng núi lửa";
    this.cameras.main.setBackgroundColor(
      this.mode === "color"
        ? "#170e30"
        : fire
          ? "#422a4b"
          : ice
            ? "#76b5d0"
            : "#479fa5",
    );
    g.clear();
    const X = 960,
      Y = 540,
      R = w.r;
    if (this.mode !== "color") {
      g.fillStyle(0x183849, 0.32).fillEllipse(
        X + 9,
        Y + 42,
        R * 2 + 20,
        R * 2 + 6,
      );
      g.fillStyle(fire ? 0x642e36 : ice ? 0x4684aa : 0x866344).fillCircle(
        X,
        Y + 22,
        R + 6,
      );
      g.fillStyle(fire ? 0xff9276 : ice ? 0xe4fcff : 0xf7dea2).fillCircle(
        X,
        Y,
        R + 5,
      );
      g.fillStyle(fire ? 0xaa655d : ice ? 0x9adcef : 0x87c581).fillCircle(
        X,
        Y,
        R,
      );
      g.lineStyle(5, 0xffffff, 0.42).strokeCircle(X, Y, R - 15);
      for (let i = 0; i < 48; i++) {
        const a = i * 2.4,
          d = R * Math.sqrt((i + 0.5) / 48) * 0.95,
          x = X + Math.cos(a) * d,
          y = Y + Math.sin(a) * d;
        g.lineStyle(2, ice ? 0xe5ffff : 0x354f43, 0.23)
          .lineBetween(x - 6, y + 2, x, y - 4)
          .lineBetween(x, y - 4, x + 5, y - 1);
      }
      if (w.t >= 17 && w.t < 20 && this.mode === "sumo")
        g.lineStyle(8, 0xffe487, 0.8).strokeCircle(X, Y, R);
      if (fire && w.hazard.at - w.t < 2.5 && this.mode === "sumo") {
        g.fillStyle(0xff643e, 0.42).fillCircle(
          X + w.hazard.x,
          Y + w.hazard.y,
          90,
        );
        g.lineStyle(4, 0xffe6a1).strokeCircle(
          X + w.hazard.x,
          Y + w.hazard.y,
          90,
        );
      }
    }
    const overlay = this.style?.draw(g, w);
    this.caption.setText((this.style?.theme ?? "") + " · " + (overlay ?? ""));
    const textures: Record<string, string> = {
      bomb: "1f4a3",
      ball: "26bd",
      enemy: "1f344",
      dodge: "1f3d0",
      ricochet: "1f3d0",
      spore: "1f48e",
      paint: "1f48e",
    };
    const props = w.entities.filter((e) => textures[e.kind]);
    props.forEach((e, i) => {
      const im =
        this.props[i] ??
        (this.props[i] = this.add.image(0, 0, textures[e.kind]).setDepth(0.5));
      im.setTexture(textures[e.kind])
        .setVisible(true)
        .setDisplaySize(
          e.kind === "bomb" ? 44 : e.r * 2,
          e.kind === "bomb" ? 44 : e.r * 2,
        )
        .setPosition(X + e.x, Y + e.y);
    });
    this.props.slice(props.length).forEach((im) => im.setVisible(false));
    const visible = w.items.concat(
      this.mode === "crown" && w.holder >= 0
        ? w.players
            .filter((p) => p.id === w.holder)
            .map((p) => ({ x: p.x, y: p.y - 44, kind: "crown" as const }))
        : [],
    );
    visible.forEach((o, i) => {
      const key = {
        speed: "26a1",
        shield: "1f6e1",
        heavy: "1faa8",
        gem: "1f48e",
        crown: "1f451",
      }[o.kind];
      const im =
        this.items[i] ??
        (this.items[i] = this.add.image(0, 0, key).setScale(0.35).setDepth(3));
      im.setTexture(key)
        .setVisible(true)
        .setPosition(X + o.x, Y + o.y + 3 * Math.sin(w.t * 4));
    });
    this.items.slice(visible.length).forEach((im) => im.setVisible(false));
    for (const p of w.players) {
      let obj = this.actors.get(p.id);
      if (!obj) {
        obj = {
          shadow: this.add.ellipse(0, 0, 64, 18, 0x122635, 0.32),
          face: this.add
            .image(
              0,
              0,
              this.mode === "racing"
                ? "1f699"
                : this.mode === "tank"
                  ? "1f69c"
                  : animals[p.id],
            )
            .setDepth(1),
          label: this.add
            .text(0, 0, "", {
              fontFamily: "system-ui",
              fontSize: "21px",
              fontStyle: "bold",
              color: "#fff",
              backgroundColor: "#203542",
              padding: { x: 6, y: 2 },
            })
            .setOrigin(0.5, 0)
            .setDepth(2),
        };
        this.actors.set(p.id, obj);
      }
      const old = this.prev?.players.find((v) => v.id === p.id) ?? p,
        x = X + Phaser.Math.Linear(old.x, p.x, blend),
        y = Y + Phaser.Math.Linear(old.y, p.y, blend);
      const fall = p.alive ? 1 : Math.max(0, 1 - (w.t - p.outAt) * 2.5),
        speed = Math.hypot(p.vx, p.vy);
      const bounce =
        Math.sin(w.t * (speed > 30 ? 14 : 3) + p.id) * (speed > 30 ? 3 : 1);
      obj.shadow.setPosition(x, y + 22).setAlpha(fall);
      obj.face
        .setPosition(x, y + bounce + 24 * (1 - fall))
        .setScale(
          (p.heavy ? 0.6 : 0.53) * fall * (p.dash ? 1.16 : 1),
          0.53 * fall * (p.dash ? 0.88 : 1),
        )
        .setAngle(
          p.alive
            ? Math.sin(w.t * 9) * Math.min(speed / 120, 4)
            : 150 * (1 - fall),
        );
      if (this.mode !== "racing" && this.mode !== "tank") {
        const pose = !p.alive
          ? 5
          : p.dash > 0
            ? 4
            : speed > 45
              ? 2 + (Math.floor(w.t * 8) % 2)
              : Math.floor(w.t * 2) % 2;
        obj.face.setTexture("wrestlers", p.id * 6 + pose);
      }
      obj.label
        .setPosition(x, y + 32)
        .setText(
          p.id +
            1 +
            " " +
            p.name +
            (this.mode === "sumo"
              ? p.ko
                ? " · " + p.ko + " KO"
                : ""
              : " · " + Math.floor(p.score)),
        )
        .setVisible(p.alive);
      g.lineStyle(4, parseInt(colors[p.id].slice(1), 16)).strokeCircle(
        x,
        y,
        31 * fall,
      );
      if (p.shield) g.lineStyle(3, 0x8fedff).strokeCircle(x, y, 38);
      if (p.dash)
        g.lineStyle(11, 0xfff0ae, 0.55).lineBetween(
          x,
          y,
          x - p.fx * 52,
          y - p.fy * 52,
        );
      if (speed > 110)
        g.fillStyle(0xffedcd, 0.5).fillCircle(
          x - p.fx * 31,
          y - p.fy * 31 + 10,
          4,
        );
      if (p.hit > old.hit && obj.face.getData("hit") !== p.hit) {
        obj.face.setData("hit", p.hit);
        this.burst(x, y);
      }
      if (prefs.flash && w.t - p.hit < 0.09) obj.face.setTint(0xffcf9c);
      else obj.face.clearTint();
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
