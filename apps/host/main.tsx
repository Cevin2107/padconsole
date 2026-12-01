import { SymbolParty, SymbolPreview, SymbolSetup, SymbolResults } from "../../games/symbol-survival/ui";
import { gameTutorial } from "../../packages/shared/game-tutorial";
import React, { useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import Phaser from "phaser";
import { createCapture3D } from "../../games/crown-capture/scene";
import { CaptureParty, CapturePreview, CaptureResults } from "../../games/crown-capture/ui";
import { GiftScene } from "../../games/gift-thief/scene";
import { createForklift3D } from "../../games/forklift-frenzy/scene";
import { ForkliftParty, ForkliftPreview, ForkliftResults } from "../../games/forklift-frenzy/ui";
import { createGift3D } from "../../games/gift-thief/three-scene";
import { GiftParty, GiftPreview, GiftResults } from "../../games/gift-thief/ui";
import { KitchenBrief, KitchenModePicker, KitchenParty, KitchenPreview, KitchenResults } from "../../games/animal-kitchen/ui";
import { ZombieParty, ZombieResults } from "../../games/zombie-survival/ui";
import { HostControls } from "./controls";
import { ArenaScene } from "./scene";
import { BombTagScene } from "../../games/bomb-tag/scene";
import { BombHud, BombResults } from "../../games/bomb-tag/ui";
import { KartScene } from "../../games/animal-kart/scene";
import { FootballScene } from "../../games/animal-football/scene";
import { createFootball3D } from "../../games/animal-football/three-scene";
import { FootballParty, FootballResults, FootballSetupScreen, StadiumPreview } from "../../games/animal-football/ui";
import { KartParty, KartResults, TrackPreview } from "../../games/animal-kart/ui";
import { tracks } from "../../games/animal-kart/tracks";
import { SumoHud, SumoResults, SumoTutorial } from "../../games/sumo-battle/ui";
import { MapVote } from "../../packages/shared/map-vote";
import { CardFan, CardSetup, CardTable } from "../../packages/cards/ui";
import { cardCatalog } from "../../packages/cards/catalog";
import { TempleScene } from "../../games/color-rush/temple-scene";
import { TerritoryHud, TerritoryResults } from "../../games/color-rush/ui";
import { rules as colorRules } from "../../games/color-rush/config";
import type { TileUpdate } from "../../games/color-rush/types";
import { useRoom, socket } from "../../packages/shared/client";
import {
  supportsBots,
  isPartyWaiting,
  roomCapacity,
  colors,
  type RoomView,
  type World,
} from "../../packages/shared/model";
import {
  games,
  playableGameIds,
  type PlayableGameId,
} from "../../packages/shared/registry";
import { unlock, effect, music, prefs } from "../../packages/shared/audio";
import {
  Avatar,
  Brand,
  Connection,
  ModeSwitch,
} from "../../packages/shared/chrome";
import "../../packages/shared/entry.css";
import "../../packages/shared/style.css";
import "./controls.css";
const hues: Record<PlayableGameId, string> = {
  "forklift-frenzy": "174",
  "crown-capture": "42",
  sumo: "145",
  color: "293",
  "bomb-tag": "341",
  "animal-kart": "174",
  "animal-football": "121",
  "animal-kitchen": "34",
  "gift-thief": "328",
  "symbol-survival": "188",
  zombie: "270",
};
const cmd = (name: string, value?: unknown) => {
  socket.emit("command", name, value);
  unlock();
};
function Board({ r }: { r: RoomView }) {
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
  const gift = r.game === "gift-thief";
  const forklift = r.game === "forklift-frenzy";
  const tag = r.game === "bomb-tag";
  const kart = r.game === "animal-kart";
  const football = r.game === "animal-football";
  useEffect(() => {
    const forklift3d = forklift && parent.current ? createForklift3D(parent.current) : undefined;
    const gift3d = gift && parent.current ? createGift3D(parent.current) : undefined;
    const capture3d = capture && parent.current ? createCapture3D(parent.current) : undefined;
    const football3d = football && parent.current ? createFootball3D(parent.current) : undefined;
    const scene = color
      ? new TempleScene(() => socket.emit("syncTiles"))
      : gift ? new GiftScene() : tag ? new BombTagScene() : kart ? new KartScene() : football ? new FootballScene() : new ArenaScene(r.game);
    const game = forklift3d || gift3d || capture3d || football3d ? undefined : new Phaser.Game({
      type: sumo ? Phaser.CANVAS : Phaser.AUTO,
      width: 1920,
      height: 1080,
      parent: parent.current!,
      scene,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      audio: { noAudio: true },
      fps: sumo ? { target: 60 } : { target: 60, limit: 60 },
    });
    function update(w: World) {
      if (forklift3d) forklift3d.snapshot(w);
      else if (capture3d) capture3d.snapshot(w);
      else if (gift3d) gift3d.snapshot(w);
      else if (football3d) football3d.snapshot(w);
      else scene.snapshot(w);
      if (forklift || capture || gift || tag || kart || football) setTv(w);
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
    function tiles(p: TileUpdate) {
      if (scene instanceof TempleScene) scene.tilePacket(p);
    }
    socket.on("world", update);
    if (color) {
      socket.on("tiles", tiles);
      socket.emit("syncTiles");
    }
    return () => {
      socket.off("world", update);
      socket.off("tiles", tiles);
      game?.destroy(true);
      forklift3d?.destroy();
      gift3d?.destroy();
      capture3d?.destroy();
      football3d?.destroy();
    };
  }, [r.round, r.leg, r.game]);
  const delivery = tv?.forklift?.event?.t;
  useEffect(() => {
    if (forklift && delivery !== undefined && r.phase === "PLAYING") effect(880);
  }, [delivery, forklift, r.phase]);
  const urgent = capture ? time <= 20 : forklift ? !!tv?.forklift && tv.forklift.roundEnd - tv.t <= 5 : gift ? time <= 30 : football ? !!tv?.football && (tv.football.overtime || tv.football.elapsed >= 150) : kart ? !!tv?.kart?.finalLap : (color || sumo || tag) && time <= 10;
  useEffect(() => {
    if (!r.paused && r.phase === "PLAYING") return music(urgent, sumo);
  }, [r.paused, r.phase, urgent, sumo]);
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
      effect(660);
      setGo(true);
      const t = setTimeout(() => setGo(false), 550);
      return () => clearTimeout(t);
    } else effect(330);
  }, [r.count, r.phase]);
  return (
    <div className="stage">
      <div ref={parent} className="canvas" />
      {forklift ? <ForkliftParty room={r} world={tv} /> : capture ? <CaptureParty room={r} world={tv} /> : gift ? <GiftParty room={r} world={tv} /> : football ? <FootballParty room={r} world={tv} /> : kart ? <KartParty room={r} world={tv} /> : tag ? <BombHud room={r} world={tv} /> : sumo ? (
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
function Selection({ r }: { r: RoomView }) {
  const hasBots = r.seats.some((p) => p.bot);
  const [cardGame, setCardGame] = useState<keyof typeof cardCatalog>();
  const [queue, setQueue] = useState<PlayableGameId[]>(["sumo"]),
    [rounds, setRounds] = useState(3);
  const [colorSeconds, setColorSeconds] = useState<number>(
    colorRules.defaultDuration,
  );
  const hasColor = queue.includes("color");
  const singleTag = queue.length === 1 && (queue[0] === "symbol-survival" || queue[0] === "forklift-frenzy" || queue[0] === "crown-capture" || queue[0] === "gift-thief" || queue[0] === "bomb-tag" || queue[0] === "animal-kart" || queue[0] === "animal-football" || queue[0] === "zombie" || queue[0] === "animal-kitchen");
  const roundOptions = singleTag ? [1] : hasColor ? colorRules.rounds : [1, 2, 3];
  const selectedRounds = singleTag ? 1 : roundOptions.some((n) => n === rounds) ? rounds : 3;
  const randomize = (size: number) => {
    const bag = [...playableGameIds];
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    setQueue(Array.from({ length: size }, (_, i) => bag[i % bag.length]));
  };
  return (
    <div className="catalog-page">
      <div className="page-intro">
        <h1>Chọn game</h1>
        <p>
          {hasBots
            ? "Phòng có bot"
            : playableGameIds.length + " mini game"}{" "}
          · {r.seats.length} người trong phòng
        </p>
      </div>
      <div className="catalog-layout">
        <Roster r={r} />
        <div className="cards">
          {Object.entries(cardCatalog).map(([key, entry]) => {
            const id = key as keyof typeof cardCatalog;
            return (
              <button
                className={
                  "game game-card-table " + (cardGame === id ? "selected" : "")
                }
                type="button"
                key={id}
                aria-pressed={cardGame === id}
                onClick={() => setCardGame(id)}
              >
                <span className="game-art game-card-art" data-game={id}>
                  <CardFan game={id} />
                </span>
                <strong>{entry.title}</strong>
                <small>Tú lơ khơ · 2–{entry.max} người</small>
              </button>
            );
          })}
          {playableGameIds.map((id) => (
            <button
              className={
                "game " + (!cardGame && queue[0] === id ? "selected" : "")
              }
              key={id}
              aria-pressed={!cardGame && queue[0] === id}
              style={{ "--hue": hues[id] } as CSSProperties}
              onClick={() => {
                setCardGame(undefined);
                setQueue([id, ...queue.slice(1)]);
              }}
            >
              <span className={"game-art " + (id === "bomb-tag" ? "tag-cover" : "")} aria-hidden="true">
                {id === "symbol-survival" ? <SymbolPreview /> : id === "forklift-frenzy" ? <ForkliftPreview /> : id === "crown-capture" ? <CapturePreview live /> : id === "gift-thief" ? <GiftPreview /> : id === "animal-kitchen" ? <KitchenPreview /> : id === "animal-football" ? <StadiumPreview id="sunny-stadium" /> : id === "animal-kart" ? <TrackPreview map={tracks[0]} /> : id !== "bomb-tag" && <img
                  className="game-cover"
                  src={"/covers/" + id + ".webp"}
                  alt=""
                  width={540}
                  height={304}
                  loading="lazy"
                />}
                <span className="game-emblem">
                  <img src={"/art/" + games[id].icon + ".svg"} alt="" />
                </span>
              </span>
              <strong>{games[id].title}</strong>
              <small>
                {games[id].min}–{games[id].max} người
              </small>
            </button>
          ))}
        </div>
        {cardGame ? (
          <CardSetup key={cardGame} room={r} gameId={cardGame} />
        ) : (
          <section className="match-settings">
            <div
              className="match-preview"
              style={{ "--hue": hues[queue[0]] } as CSSProperties}
            >
              <img src={"/art/" + games[queue[0]].icon + ".svg"} alt="" />
              <div>
                <h2>{games[queue[0]].title}</h2>
                <p>{games[queue[0]].description}</p>
              </div>
            </div>
            <div className="setup-options">
              <label>
                Thể thức
                <select
                  value={queue.length}
                  onChange={(e) => randomize(+e.target.value)}
                >
                  {[1, 3, 5, 10].map((n) => (
                    <option key={n} value={n}>
                      {n === 1 ? "Trận đơn" : "Giải đấu · " + n + " game"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Số hiệp mỗi trận
                <select
                  value={selectedRounds}
                  onChange={(e) => setRounds(+e.target.value)}
                >
                  {roundOptions.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
            </div>
            {queue.length > 1 && (
              <>
                <button onClick={() => randomize(queue.length)}>
                  Bốc thăm lại
                </button>
                <div className="line">
                  {queue.map((v, i) => (
                    <label key={i}>
                      Chặng {i + 1}
                      <select
                        value={v}
                        onChange={(e) =>
                          setQueue(
                            queue.map((x, j) =>
                              j === i ? (e.target.value as PlayableGameId) : x,
                            ),
                          )
                        }
                      >
                        {playableGameIds.map((id) => (
                          <option key={id} value={id}>
                            {games[id].title}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </>
            )}
            {hasColor && (
              <label>
                Thời gian Color Rush
                <select
                  value={colorSeconds}
                  onChange={(e) => setColorSeconds(+e.target.value)}
                >
                  {colorRules.durations.map((n) => (
                    <option key={n} value={n}>
                      {n} giây
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              className="primary wide"
              onClick={() =>
                cmd("configure", {
                  queue,
                  rounds: selectedRounds,
                  ...(hasColor ? { colorSeconds } : {}),
                })
              }
            >
              Xem hướng dẫn
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
function Invite({ room }: { room: RoomView }) {
  const [copy, setCopy] = useState(false);
  async function copyLink() {
    try {
      if (navigator.clipboard?.writeText)
        await navigator.clipboard.writeText(room.url);
      else {
        const input = document.createElement("textarea");
        input.value = room.url;
        input.style.position = "fixed";
        input.style.opacity = "0";
        document.body.append(input);
        try {
          input.select();
          if (!document.execCommand("copy")) return;
        } finally {
          input.remove();
        }
      }
      setCopy(true);
    } catch {
      setCopy(false);
    }
  }
  return (
      <section className="connect-card">
        <div>
          <h2>Kết nối điện thoại</h2>
          <p>Quét QR bằng camera rồi nhập tên để vào phòng.</p>
        </div>
        <img
          className="qr"
          src={"/qr/" + room.code}
          alt="QR vào phòng"
          width={224}
          height={224}
        />
        <div className="room-code" aria-label={"Mã phòng " + room.code}>
          {[...room.code].map((letter, i) => (
            <span key={i}>{letter}</span>
          ))}
        </div>
        <div className="share">
          <code>{room.url}</code>
          <button className="secondary compact" onClick={copyLink}>
            {copy ? "Đã sao chép" : "Sao chép"}
          </button>
        </div>
      </section>
  );
}
function InviteMenu({ room, floating = false }: { room: RoomView; floating?: boolean }) {
  return (
    <details className={floating ? "host-invite host-invite-floating" : "host-invite"}>
      <summary>{floating ? `Mã phòng ${room.code} · Mời` : "Mời người chơi"}</summary>
      <Invite room={room} />
    </details>
  );
}
function Lobby({ room }: { room: RoomView }) {
  return (
    <div className="lobby-grid">
      <section className="hero">
        <div className="hero-scene" aria-hidden="true">
          <div className="hero-orbit" />
          <Avatar id={2} className="hero-panda" />
          <Avatar id={0} className="hero-bear" />
          <Avatar id={1} className="hero-tiger" />
          <span className="hero-star">✦</span>
        </div>
        <div className="hero-copy">
          <h1>
            Đấu trường
            <br />
            tại gia<span>.</span>
          </h1>
          <p>TV là sân chơi, điện thoại là tay cầm.</p>
        </div>
      </section>
      <Invite room={room} />
    </div>
  );
}
function Roster({ r }: { r: RoomView }) {
  const maxSeats = r.cardSettings ? cardCatalog[r.cardSettings.game].max :
    r.phase === "LOBBY" || r.phase === "GAME_SELECTION" ? roomCapacity :
    Math.min(...r.queue.map((id) => games[id].max));
  const ready = r.seats.filter((p) => p.ready && p.online).length;
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState("");
  const stop = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => stop.current?.(), []);
  function addBot() {
    if (stop.current) return;
    if (!socket.connected) {
      setNotice("Mất kết nối với phòng. Hãy thử lại khi đã kết nối.");
      return;
    }
    const knownIds = new Set(r.seats.map((p) => p.id));
    const onRoom = (next: RoomView) => {
      if (next.code !== r.code) return;
      const bot = next.seats.find((p) => p.bot && !knownIds.has(p.id));
      if (bot) finish("Đã thêm " + bot.name + ".");
    };
    const onDisconnect = () =>
      finish("Mất kết nối trong lúc thêm bot. Kiểm tra danh sách rồi thử lại.");
    const onProblem = (message: string) => finish(message);
    const timer = setTimeout(
      () =>
        finish(
          "Máy chủ chưa xác nhận thêm bot. Kiểm tra kết nối hoặc phiên bản đang chạy.",
        ),
      4000,
    );
    stop.current = () => {
      clearTimeout(timer);
      socket
        .off("room", onRoom)
        .off("disconnect", onDisconnect)
        .off("problem", onProblem);
      stop.current = undefined;
    };
    function finish(message: string) {
      stop.current?.();
      setAdding(false);
      setNotice(message);
    }
    socket
      .on("room", onRoom)
      .on("disconnect", onDisconnect)
      .on("problem", onProblem);
    setAdding(true);
    setNotice("Đang thêm bot…");
    cmd("addBot");
  }
  return (
    <section className="roster">
      <div className="roster-title">
        <div>
          <h2>
            Người chơi <span>{r.seats.length}/{maxSeats}</span>
          </h2>
          <p>
            {r.seats.length
              ? ready + " đã sẵn sàng"
              : "Đang chờ người chơi quét QR"}
          </p>
        </div>
        <div className="roster-actions">
          {(["LOBBY", "GAME_SELECTION"].includes(r.phase) ||
            (r.phase === "TUTORIAL" && (r.cardSettings || r.queue.every(supportsBots)))) && (
            <button
              className="secondary"
              disabled={adding || r.seats.length >= maxSeats}
              onClick={addBot}
            >
              + Thêm bot
            </button>
          )}
          {r.phase === "LOBBY" && (
            <button className="primary" onClick={() => cmd("select")}>
              Chọn game
            </button>
          )}
        </div>
      </div>
      {notice && (
        <p className="bot-notice" role="status">
          {notice}
        </p>
      )}
      <div className="roster-grid">
        {r.seats.map((p) => (
          <div className="chip" key={p.id}>
            <Avatar id={p.avatar ?? p.id} />
            <div>
              <b>
                {p.id + 1} · {p.name}
              </b>
              <small data-ready={p.ready && p.online}>
                {p.bot
                  ? "Bot · Sẵn sàng"
                  : !p.online
                    ? "Mất kết nối"
                    : p.ready
                      ? "Sẵn sàng"
                      : "Đang chuẩn bị"}
              </small>
              {!p.bot && p.online && (
                <small className="party-ping">
                  Ping {p.ping === undefined ? "—" : p.ping + " ms"}
                </small>
              )}
            </div>
            {isPartyWaiting(r.phase) && (
              <button
                className="secondary compact"
                aria-label={p.bot ? "Bỏ " + p.name : "Mời " + p.name + " ra khỏi phòng"}
                title={p.bot ? "Bỏ bot" : "Mời người chơi ra khỏi phòng"}
                onClick={() => cmd(p.bot ? "removeBot" : "kickPlayer", p.id)}
              >
                ×
              </button>
            )}
          </div>
        ))}
        {r.phase === "LOBBY" &&
          Array.from({ length: Math.max(0, 4 - r.seats.length) }, (_, i) => (
            <div className="empty-seat" key={i}>
              <span aria-hidden="true">+</span>Chỗ trống
            </div>
          ))}
      </div>
    </section>
  );
}
function App() {
  const { room: r, error, online } = useRoom("host");
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [r?.phase]);
  return <>
    <HostScreen room={r} error={error} online={online} />
    <HostControls room={r} command={cmd} replayZombie={() => { unlock(); socket.emit("zombieReplay", false); }} />
  </>;
}
function HostScreen({ room: r, error, online }: { room?: RoomView; error: string; online: boolean }) {
  if (!r)
    return (
      <main>
        <header className="topbar">
          <Brand />
          <ModeSwitch role="host" />
        </header>
        <h1>Party Arena</h1>
        <p>{error || "Đang mở phòng…"}</p>
      </main>
    );
  if (
    r.cardSettings &&
    (r.phase === "COUNTDOWN" ||
      r.phase === "PLAYING" ||
      r.phase.endsWith("RESULT"))
  )
    return <><InviteMenu room={r} floating /><CardTable room={r} /></>;
  if (r.game === "zombie" && ["COUNTDOWN", "PLAYING", "TIME_UP"].includes(r.phase))
    return <ZombieParty room={r} />;
  if (r.game === "zombie" && r.zombieResult && r.phase.endsWith("RESULT"))
    return <ZombieResults room={r} />;
  if (r.game === "animal-kitchen" && ["COUNTDOWN", "PLAYING", "TIME_UP"].includes(r.phase))
    return <><InviteMenu room={r} floating /><KitchenParty room={r} command={cmd} /></>;
  if (r.game === "symbol-survival" && ["COUNTDOWN", "PLAYING", "TIME_UP"].includes(r.phase))
    return <SymbolParty key={r.roundKey} room={r} />;
  if (["GIFT_INTRO", "COUNTDOWN", "PLAYING", "TIME_UP"].includes(r.phase))
    return <><InviteMenu room={r} floating /><Board r={r} /></>;
  const game = games[r.game],
    result = r.phase.endsWith("RESULT");
  const tutorial = gameTutorial(r);
  return (
    <main className="host">
      <header className="topbar">
        <Brand />
        <div className="top-actions">
          <ModeSwitch role="host" />
          <Connection online={online}>
            {"Mã phòng " + r.code + (online ? "" : " · Mất kết nối")}
          </Connection>
          {r.phase !== "LOBBY" && <InviteMenu key={r.phase} room={r} />}
        </div>
      </header>
      {r.phase === "LOBBY" && <Lobby room={r} />}
      {r.phase === "GAME_SELECTION" && <Selection r={r} />}
      {r.phase === "MAP_VOTE" && <MapVote room={r} />}
      {r.phase === "KITCHEN_BRIEF" && <KitchenBrief room={r} command={cmd} />}
      {r.football && ["FOOTBALL_TEAMS","FOOTBALL_MODE","FOOTBALL_LINEUP"].includes(r.phase) && <FootballSetupScreen room={r} command={cmd} />}
      {r.phase === "TUTORIAL" && r.cardSettings && (
        <section className="brief card-lobby" data-game={r.cardSettings.game}>
          <CardFan game={r.cardSettings.game} />
          <h1>{cardCatalog[r.cardSettings.game].title}</h1>
          <p>{cardCatalog[r.cardSettings.game].hint}</p>
          <p>
            {r.rounds} ván ·{" "}
            {r.cardSettings.timer
              ? r.cardSettings.timer + " giây mỗi lượt"
              : "Không giới hạn thời gian"}{" "}
            · Bài riêng trên điện thoại
          </p>
          <p>
            {r.seats.filter((seat) => seat.ready && seat.online).length}/
            {r.seats.length} người sẵn sàng
          </p>
          <button
            className="primary"
            disabled={
              r.seats.length < 2 ||
              r.seats.some((seat) => !seat.ready || !seat.online)
            }
            onClick={() => cmd("start")}
          >
            Bắt đầu
          </button>
        </section>
      )}
      {r.phase === "TUTORIAL" && !r.cardSettings && r.game === "animal-football" && (
        <section className="football-setup football-start">
          <div className="football-start-copy">
            <h1>Animal Football</h1>
            <p>Đá bóng đồng đội. Chuyền, giữ để sút và dùng kỹ năng nhặt trên sân.</p>
            <div className="football-controls">
              <button className="primary" disabled={!r.seats.length || r.seats.some(player => !player.online)} onClick={() => cmd("footballQuickStart")}>Bắt đầu</button>
              <button className="secondary" disabled={r.seats.length < 2 || r.seats.some(player => !player.online || !player.ready)} onClick={() => cmd("start")}>Tùy chỉnh trận</button>
            </div>
            <p className="football-start-status">{!r.seats.length ? "Kết nối một tay cầm để bắt đầu."
              : r.seats.some(player => !player.online) ? "Đang chờ cầu thủ kết nối lại."
              : r.seats.length === 1 ? "Game sẽ tự thêm một bot làm đối thủ."
              : "Bắt đầu ngay với hai đội cân bằng trên Sunny Stadium. Để tùy chỉnh, tất cả cầu thủ cần xác nhận sẵn sàng."}</p>
          </div>
          <StadiumPreview id="sunny-stadium" />
        </section>
      )}
      {r.phase === "TUTORIAL" && !r.cardSettings && r.game !== "animal-football" && (
        <section className="brief">
          <img src={"/art/" + game.icon + ".svg"} alt="" />
          <h1>{game.title}</h1>
          {r.game === "symbol-survival" ? <><p>{tutorial?.goal}</p><SymbolSetup room={r} command={cmd} /></> : tutorial ? <>
            <p>{tutorial.goal}</p>
            <ul className="game-control-guide">{tutorial.controls.map(control => <li key={control}>{control}</li>)}</ul>
            {tutorial.setup && <p>{tutorial.setup}</p>}
            {tutorial.format && <p>{tutorial.format}</p>}
          </> : <p>{game.description}</p>}
          {r.game === "sumo" && <SumoTutorial />}
          {r.game === "animal-kitchen" && <KitchenModePicker room={r} command={cmd} />}
          <p className="ready-hint">
            {r.seats.filter((p) => p.ready && p.online).length}/{r.seats.length}{" "}
            người sẵn sàng{r.seats.length < 2 && " · Cần ít nhất 2 người"}
          </p>
          <button
            className="primary"
            disabled={
              r.seats.length < 2 || r.seats.some((p) => !p.ready || !p.online)
            }
            onClick={() => cmd("start")}
          >
            Bắt đầu
          </button>
        </section>
      )}
      {result && (
        <section className="results">
          <h1>
            {r.game === "animal-kitchen" && r.queue.length === 1 ? "Kết quả bếp" : r.phase === "FINAL_RESULT"
              ? r.queue.length === 1 ? "Kết quả trận" : "Tổng kết giải"
              : "Kết quả hiệp " + r.round}
          </h1>
          <p>
            Chặng {r.leg + 1}/{r.queue.length} · {game.title}
          </p>
          {r.game === "symbol-survival" && r.symbolResult ? <SymbolResults room={r} /> : r.game === "forklift-frenzy" && r.forkliftResult ? <ForkliftResults room={r} /> : r.game === "crown-capture" && r.captureResult ? <CaptureResults room={r} /> : r.game === "gift-thief" && r.giftResult ? <GiftResults room={r} /> : r.game === "animal-kitchen" && r.kitchenResult ? <KitchenResults room={r} command={cmd} /> : r.game === "animal-football" && r.footballResult ? <FootballResults room={r} command={cmd} /> : r.game === "animal-kart" && r.kartResult ? <KartResults room={r} command={cmd} /> : r.game === "bomb-tag" && r.tagResult ? <BombResults room={r} /> : r.game === "sumo" && r.sumoResult ? (
            <SumoResults room={r} />
          ) : r.game === "color" && r.territoryResult ? (
            <TerritoryResults room={r} />
          ) : (
            [...r.seats]
              .sort(
                (a, b) =>
                  (r.points[b.id] || 0) - (r.points[a.id] || 0) ||
                  (r.match[b.id] || 0) - (r.match[a.id] || 0),
              )
              .map((p) => (
                <div className="standing" key={p.id}>
                  <Avatar id={p.avatar ?? p.id} />
                  <b>{p.name}</b>
                  <span>
                    Hiệp {fmt(r.roundScore[p.id])} · Trận {fmt(r.match[p.id])} ·
                    Giải {fmt(r.points[p.id])}
                  </span>
                </div>
              ))
          )}
        </section>
      )}
      {!result && r.phase !== "GAME_SELECTION" && <Roster r={r} />}
      <p role="status">{error}</p>
    </main>
  );
}
const fmt = (v: number) => Number((v || 0).toFixed(1));
const explicitHost =
  new URLSearchParams(location.search).get("mode") === "host";
if (!explicitHost && matchMedia("(orientation: portrait)").matches) {
  location.replace("/join");
} else {
  createRoot(document.getElementById("root")!).render(
    <App />,
  );
}
