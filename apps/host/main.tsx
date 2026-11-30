import React, { useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import Phaser from "phaser";
import { ArenaScene } from "./scene";
import { SumoHud, SumoResults, SumoTutorial } from "../../games/sumo-battle/ui";
import { sumoMaps } from "../../games/sumo-battle/config";
import { CardSetup, CardTable } from "../../packages/cards/ui";
import { cardCatalog } from "../../packages/cards/catalog";
import { TempleScene } from "../../games/color-rush/temple-scene";
import { TerritoryHud, TerritoryResults } from "../../games/color-rush/ui";
import { rules as colorRules } from "../../games/color-rush/config";
import type { TileUpdate } from "../../games/color-rush/types";
import { useRoom, socket } from "../../packages/shared/client";
import {
  maps,
  supportsBots,
  colors,
  type RoomView,
  type World,
  type MapName,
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
const hues: Record<PlayableGameId, string> = {
  sumo: "145",
  color: "293",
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
  useEffect(() => {
    const scene = color
      ? new TempleScene(() => socket.emit("syncTiles"))
      : new ArenaScene(r.game);
    const game = new Phaser.Game({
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
      scene.snapshot(w);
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
      setTime(Math.max(0, Math.ceil(w.limit - w.t)));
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
      game.destroy(true);
    };
  }, [r.round, r.leg, r.game]);
  const urgent = (color || sumo) && time <= 10;
  useEffect(() => {
    if (!r.paused && r.phase === "PLAYING") return music(urgent, sumo);
  }, [r.paused, r.phase, urgent, sumo]);
  useEffect(() => {
    if ((color || sumo) && r.phase === "PLAYING" && (time === 10 || time <= 5))
      effect(time <= 3 ? 740 : 520);
  }, [time, color, sumo, r.phase]);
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
      {sumo ? (
        <SumoHud
          room={r}
          world={tv}
          seconds={time}
          pause={() => cmd("pause")}
        />
      ) : color ? (
        <TerritoryHud
          room={r}
          world={tv}
          seconds={r.phase === "TIME_UP" ? 0 : time}
          pause={() => cmd("pause")}
        />
      ) : (
        <div className="hud">
          <strong>{games[r.game].title}</strong>
          <span>
            {r.game === "color" ? "Sàn disco" : r.map} · Hiệp {r.round}/
            {r.rounds} · {time}s
          </span>
          {!r.paused && <button onClick={() => cmd("pause")}>Tạm dừng</button>}
        </div>
      )}
      {!r.paused &&
        (r.phase === "COUNTDOWN" || r.phase === "TIME_UP" || go) && (
          <div className="count" key={r.count}>
            {r.phase === "TIME_UP"
              ? sumo && time > 0
                ? "HẾT HIỆP"
                : "HẾT GIỜ"
              : r.count || "GO!"}
          </div>
        )}
      {r.paused && (
        <div className="pause-overlay">
          <section className="pause-panel" aria-labelledby="pause-title">
            <h2 id="pause-title">Tạm dừng</h2>
            <button className="primary wide" onClick={() => cmd("resume")}>
              Tiếp tục
            </button>
            <div className="pause-actions">
              <button className="secondary" onClick={() => cmd("restart")}>
                Chơi lại hiệp
              </button>
              <button className="secondary" onClick={() => cmd("lobby")}>
                Về sảnh
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
function Settings() {
  const [, refresh] = useState(0);
  const save = () => {
    localStorage.setItem("arena.audio", JSON.stringify(prefs));
    refresh((n) => n + 1);
  };
  return (
    <details className="settings">
      <summary>Âm thanh và hiệu ứng</summary>
      {(["master", "music", "sfx"] as const).map((k, i) => (
        <label key={k}>
          {["Âm lượng chung", "Nhạc nền", "Hiệu ứng âm thanh"][i]}
          <input
            type="range"
            min="0"
            max="1"
            step=".05"
            value={prefs[k]}
            onChange={(e) => {
              prefs[k] = +e.target.value;
              save();
            }}
          />
        </label>
      ))}
      {(["shake", "flash"] as const).map((k, i) => (
        <label key={k}>
          <input
            type="checkbox"
            checked={prefs[k]}
            onChange={(e) => {
              prefs[k] = e.target.checked;
              save();
            }}
          />
          {["Rung màn hình", "Chớp khi va chạm"][i]}
        </label>
      ))}
    </details>
  );
}
function Selection({ r }: { r: RoomView }) {
  const hasBots = r.seats.some((p) => p.bot);
  const [cardGame, setCardGame] = useState<keyof typeof cardCatalog>();
  const [queue, setQueue] = useState<PlayableGameId[]>(["sumo"]),
    [map, setMap] = useState<MapName>(r.map),
    [rounds, setRounds] = useState(3);
  const [colorSeconds, setColorSeconds] = useState<number>(
    colorRules.defaultDuration,
  );
  const hasColor = queue.includes("color");
  const roundOptions = hasColor ? colorRules.rounds : [1, 2, 3];
  const selectedRounds = roundOptions.some((n) => n === rounds) ? rounds : 3;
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
            ? "Phòng có bot · Chọn Sumo Battle hoặc Color Rush"
            : playableGameIds.length + " mini game"}{" "}
          · {r.seats.length} người trong phòng
        </p>
      </div>
      <div className="catalog-layout">
        <Roster r={r} />
        <div className="cards">
          {Object.entries(cardCatalog).map(([key, entry], index) => {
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
                <span className="game-art game-card-art" aria-hidden="true">
                  {["♠", "♥", "♦", "♣"][index]}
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
              <span className="game-art">
                <img
                  className="game-cover"
                  src={"/covers/" + id + ".webp"}
                  alt=""
                  width={540}
                  height={304}
                  loading="lazy"
                />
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
            {queue.includes("sumo") && (
              <div className="map-setting">
                <label>
                  Bản đồ
                  <select
                    value={map}
                    aria-describedby="sumo-map-hint"
                    onChange={(e) => setMap(e.target.value as MapName)}
                  >
                    {maps.map((m) => (
                      <option key={m} value={m}>
                        {sumoMaps[m].title}
                      </option>
                    ))}
                  </select>
                </label>
                <p id="sumo-map-hint" aria-live="polite">
                  {sumoMaps[map].hint}
                </p>
              </div>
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
                  map,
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
function Lobby({ room }: { room: RoomView }) {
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
    </div>
  );
}
function Roster({ r }: { r: RoomView }) {
  const maxSeats = r.cardSettings ? cardCatalog[r.cardSettings.game].max : 10;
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
            </div>
            {p.bot && (
              <button
                className="secondary compact"
                aria-label={"Bỏ " + p.name}
                onClick={() => cmd("removeBot", p.id)}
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
    return <CardTable room={r} />;
  if (["COUNTDOWN", "PLAYING", "TIME_UP"].includes(r.phase))
    return <Board r={r} />;
  const game = games[r.game],
    result = r.phase.endsWith("RESULT");
  return (
    <main className="host">
      <header className="topbar">
        <Brand />
        <div className="top-actions">
          <ModeSwitch role="host" />
          <Connection online={online}>
            {online ? "LAN · " + r.code : "Mất kết nối"}
          </Connection>
          {r.phase !== "LOBBY" && (
            <button className="secondary compact" onClick={() => cmd("lobby")}>
              Về sảnh
            </button>
          )}
          {document.fullscreenEnabled && (
            <button
              className="secondary compact"
              onClick={() => {
                void (
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen()
                ).catch(() => {});
              }}
            >
              Toàn màn hình
            </button>
          )}
        </div>
      </header>
      {r.phase === "LOBBY" && <Lobby room={r} />}
      {r.phase === "GAME_SELECTION" && <Selection r={r} />}
      {r.phase === "TUTORIAL" && r.cardSettings && (
        <section className="brief">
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
      {r.phase === "TUTORIAL" && !r.cardSettings && (
        <section className="brief">
          <img src={"/art/" + game.icon + ".svg"} alt="" />
          <h1>{game.title}</h1>
          <p>{game.description}</p>
          {r.game === "sumo" && <SumoTutorial map={r.map} />}
          {r.game === "color" && (
            <div className="paint-tutorial">
              <span>Chạy để tô màu!</span>
              <span>Cướp ô màu của đối thủ!</span>
              <span>Ai có nhiều ô nhất sẽ thắng!</span>
            </div>
          )}
          <p>
            {r.game === "sumo"
              ? "Đảo bắt đầu thu hẹp sau 30 giây và thu nhanh hơn sau 60 giây. Mỗi người còn trên đảo khi hết hiệp nhận 1 điểm."
              : r.game === "crown"
                ? "Mỗi giây giữ vương miện được tính vào thành tích."
                : r.game === "treasure"
                  ? "Mỗi viên ngọc ghi một điểm và xuất hiện lại ở vị trí mới."
                  : ""}
          </p>
          <p>
            {game.pad === "steer"
              ? "Mũi tên đánh lái · Giữ ga để chạy, giữ phanh để chậm lại"
              : game.pad === "dpad"
                ? "Dùng phím hướng trên điện thoại"
                : "Joystick để di chuyển"}{" "}
            {game.action && "· " + game.action + " "}·{" "}
            {r.game === "color"
              ? (r.colorSeconds ?? colorRules.defaultDuration)
              : game.seconds}
            s/hiệp
          </p>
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
            {r.phase === "FINAL_RESULT"
              ? "Tổng kết giải"
              : "Kết quả hiệp " + r.round}
          </h1>
          <p>
            Chặng {r.leg + 1}/{r.queue.length} · {game.title}
          </p>
          {r.game === "sumo" && r.sumoResult ? (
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
          <button
            onClick={() => cmd(r.phase === "FINAL_RESULT" ? "rematch" : "next")}
          >
            {r.phase === "FINAL_RESULT" ? "Tái đấu" : "Tiếp theo"}
          </button>
        </section>
      )}
      {!result && r.phase !== "GAME_SELECTION" && <Roster r={r} />}
      <Settings />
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
  createRoot(document.getElementById("root")!).render(<App />);
}
