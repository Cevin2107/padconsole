import { ArenaAtmosphere } from "../../packages/shared/arena-atmosphere";
import { useEffect, useRef, useState } from "react";
import { socket } from "../../packages/shared/client";
import { effect, sound } from "../../packages/shared/audio";
import { games } from "../../packages/shared/registry";
import type { GameId, RoomView, World } from "../../packages/shared/model";
import { rules as colorRules } from "../../games/color-rush/config";
import { CaptureParty } from "../../games/crown-capture/ui";
import { ParkParty } from "../../games/animal-park/ui";
import { ForkliftParty } from "../../games/forklift-frenzy/ui";
import { GiftParty } from "../../games/gift-thief/ui";
import { BombHud } from "../../games/bomb-tag/ui";
import { FootballParty } from "../../games/animal-football/ui";
import { KartParty } from "../../games/animal-kart/ui";
import { SumoHud } from "../../games/sumo-battle/ui";
import { TerritoryHud } from "../../games/color-rush/ui";
import type { TileUpdate } from "../../games/color-rush/types";

export type Renderer = {
  snapshot(world: World): void;
  destroy(): void;
  tilePacket?(packet: TileUpdate): void;
};
type MountRenderer = (parent: HTMLElement) => Renderer | Promise<Renderer>;

export async function loadRenderer(id: GameId, sync: () => void = () => { socket.emit("syncTiles"); }): Promise<MountRenderer> {
  switch (id) {
    case "animal-park":
      return (await import("../../games/animal-park/scene")).createParkRenderer;
    case "forklift-frenzy":
      return (await import("../../games/forklift-frenzy/scene")).createForklift3D;
    case "crown-capture":
      return (await import("../../games/crown-capture/scene")).createCapture3D;
    case "gift-thief": {
      const { createGift3D } = await import("../../games/gift-thief/three-scene");
      return parent => createGift3D(parent) ?? loadCanvas(id).then(mount => mount(parent));
    }
    case "animal-football": {
      const { createFootball3D } = await import("../../games/animal-football/three-scene");
      return parent => createFootball3D(parent) ?? loadCanvas(id).then(mount => mount(parent));
    }
    default:
      return loadCanvas(id, sync);
  }
}

async function loadCanvas(id: GameId, sync: () => void = () => { socket.emit("syncTiles"); }): Promise<MountRenderer> {
  const [graphics, sceneFactory] = await Promise.all([
    import("phaser"),
    id === "color" ? import("../../games/color-rush/temple-scene").then(m => () => new m.TempleScene(sync))
      : id === "gift-thief" ? import("../../games/gift-thief/scene").then(m => () => new m.GiftScene())
      : id === "bomb-tag" ? import("../../games/bomb-tag/scene").then(m => () => new m.BombTagScene())
      : id === "animal-kart" ? import("../../games/animal-kart/scene").then(m => () => new m.KartScene())
      : id === "animal-football" ? import("../../games/animal-football/scene").then(m => () => new m.FootballScene())
      : import("./scene").then(m => () => new m.ArenaScene(id)),
  ]);
  const Phaser = graphics.default;
  return parent => {
    const scene = sceneFactory();
    const sumo = id === "sumo";
    const game = new Phaser.Game({
      type: sumo ? Phaser.CANVAS : Phaser.AUTO,
      width: 1920,
      height: 1080,
      parent,
      scene,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      audio: { noAudio: true },
      fps: sumo ? { target: 60 } : { target: 60, limit: 60 },
    });
    return {
      snapshot: world => scene.snapshot(world),
      destroy: () => game.destroy(true),
      tilePacket: "tilePacket" in scene ? packet => scene.tilePacket(packet) : undefined,
    };
  };
}

export default function Board({ r }: { r: RoomView }) {
  const parent = useRef<HTMLDivElement>(null),
    [time, setTime] = useState(
      r.game === "color"
        ? (r.colorSeconds ?? colorRules.defaultDuration)
        : games[r.game].seconds,
    );
  const [tv, setTv] = useState<World>();
  const color = r.game === "color";
  const sumo = r.game === "sumo";
  const capture = r.game === "crown-capture";
  const park = r.game === "animal-park";
  const gift = r.game === "gift-thief";
  const forklift = r.game === "forklift-frenzy";
  const tag = r.game === "bomb-tag";
  const kart = r.game === "animal-kart";
  const football = r.game === "animal-football";
  const [rendererStatus, setRendererStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const container = parent.current!;
    const surface = document.createElement("div");
    surface.className = "board-surface";
    container.append(surface);
    let active = true;
    let renderer: Renderer | undefined;
    let latest: World | undefined;
    let lastHudAt = -Infinity;
    setRendererStatus("loading");

    function update(w: World) {
      const changedRound = latest?.roundKey !== w.roundKey || !latest;
      latest = w;
      renderer?.snapshot(w);
      if (park || forklift || capture || gift || tag || kart || football) {
        const now = performance.now();
        if (changedRound || w.done || now - lastHudAt >= 60) {
          lastHudAt = now;
          setTv(w);
        }
      }
      if (color)
        setTv((old) =>
          old?.territory?.revision === w.territory?.revision &&
          old?.roundKey === w.roundKey
            ? old
            : w,
        );
      if (sumo)
        setTv((old) =>
          old?.done === w.done &&
          old?.players.length === w.players.length &&
          w.players.every((p, i) => p.alive === old.players[i].alive)
            ? old
            : w,
        );
      setTime(Math.max(0, Math.ceil(tag ? (w.holder < 0 ? 0 : (w.tag?.expires ?? 0) - w.t) : w.limit - w.t)));
    }
    const tiles = (packet: TileUpdate) => renderer?.tilePacket?.(packet);
    socket.on("world", update);
    if (color) socket.on("tiles", tiles);
    void loadRenderer(r.game).then(async mount => {
      if (!active) return;
      const loaded = await mount(surface);
      if (!active) {
        loaded.destroy();
        return;
      }
      renderer = loaded;
      if (latest) renderer.snapshot(latest);
      if (color) socket.emit("syncTiles");
      setRendererStatus("ready");
    }).catch(() => {
      if (active) setRendererStatus("error");
    });

    return () => {
      active = false;
      socket.off("world", update);
      socket.off("tiles", tiles);
      renderer?.destroy();
      surface.remove();
    };
  }, [r.round, r.leg, r.game, color, attempt]);
  const delivery = tv?.forklift?.event?.t;
  useEffect(() => {
    if (forklift && delivery !== undefined && r.phase === "PLAYING") sound("cargo");
  }, [delivery, forklift, r.phase]);
  useEffect(() => {
    if ((color || sumo) && r.phase === "PLAYING" && (time === 10 || time <= 5))
      effect(time <= 3 ? 740 : 520);
  }, [time, color, sumo, r.phase]);
  useEffect(() => {
    if ((tag || capture) && time > 0 && time <= 5 && r.phase === "PLAYING" && !r.paused) effect(580 + (5 - time) * 95);
  }, [tag, capture, time, r.phase, r.paused]);
  const [go, setGo] = useState(false);
  useEffect(() => {
    if (r.phase === "PLAYING") {
      setGo(true);
      const t = setTimeout(() => setGo(false), 550);
      return () => clearTimeout(t);
    }
  }, [r.count, r.phase]);
  return (
    <div className="stage">
      <div ref={parent} className="canvas" />
      <ArenaAtmosphere game={r.game} paused={r.paused} />
      {rendererStatus === "loading" && <p className="board-loading" role="status">Đang tải sân chơi…</p>}
      {rendererStatus === "error" && <div className="board-loading" role="alert">
        <p>Không tải được sân chơi.</p>
        <button className="primary" onClick={() => setAttempt(value => value + 1)}>Thử lại</button>
      </div>}
      {park ? <ParkParty world={tv} /> : forklift ? <ForkliftParty room={r} world={tv} /> : capture ? <CaptureParty room={r} world={tv} /> : gift ? <GiftParty room={r} world={tv} /> : football ? <FootballParty room={r} world={tv} /> : kart ? <KartParty room={r} world={tv} /> : tag ? <BombHud room={r} world={tv} /> : sumo ? (
        <SumoHud
          room={r}
          world={tv}
          seconds={time}

        />
      ) : color ? (
        <TerritoryHud
          room={r}
          world={tv}
          seconds={r.phase === "TIME_UP" ? 0 : time}

        />
      ) : (
        <div className="hud">
          <strong>{games[r.game].title}</strong>
          <span>
            {r.game === "color" ? "Sàn disco" : r.map} · Hiệp {r.round}/
            {r.rounds} · {time}s
          </span>
        </div>
      )}
      {!r.paused &&
        (r.phase === "COUNTDOWN" || r.phase === "TIME_UP" || go) && (
          <div className="count" key={r.count}>
            {r.phase === "TIME_UP"
              ? tag ? "KẾT THÚC" : sumo && time > 0
                ? "HẾT HIỆP"
                : "HẾT GIỜ"
              : r.count || "GO!"}
          </div>
        )}
    </div>
  );
}
