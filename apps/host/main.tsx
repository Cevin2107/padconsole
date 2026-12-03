import { MatchAudio } from "./match-audio";
import { gameTutorial } from "../../packages/shared/game-tutorial";
import React, { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from "react";
import { createRoot } from "react-dom/client";
import { ForkliftResults } from "../../games/forklift-frenzy/ui";
import { GiftResults } from "../../games/gift-thief/ui";
import { HostControls } from "./controls";
import { BombResults } from "../../games/bomb-tag/ui";
import { FootballResults, FootballSetupScreen, StadiumPreview } from "../../games/animal-football/ui";
import { KartResults } from "../../games/animal-kart/ui";
import { SumoResults, SumoTutorial } from "../../games/sumo-battle/ui";

import { cardCatalog } from "../../packages/cards/catalog";
import { TerritoryResults } from "../../games/color-rush/ui";
import { rules as colorRules } from "../../games/color-rush/config";
import { useRoom, socket } from "../../packages/shared/client";
import {
  supportsBots,
  isPartyWaiting,
  roomCapacity,
  colors,
  type RoomView,
} from "../../packages/shared/model";
import {
  games,
  playableGameIds,
  type PlayableGameId,
} from "../../packages/shared/registry";
import { unlock, prefs } from "../../packages/shared/audio";
import {
  Avatar,
  Brand,
  Connection,
  ModeSwitch,
} from "../../packages/shared/chrome";
import "../../packages/shared/entry.css";
import "../../packages/shared/style.css";
import "./controls.css";
const loadBoard = () => import("./board");
const Board = lazy(loadBoard);
const GameDemo = lazy(() => import("./game-demo"));
const BirdParty = lazy(() => import("../../games/bird-count/ui").then(m => ({default: m.BirdParty})));
const MapVote = lazy(() => import("../../packages/shared/map-vote").then(m => ({ default: m.MapVote })));
const ParkSelection = lazy(() => import("../../games/animal-park/ui").then(m => ({ default: m.ParkSelection })));
const ParkResults = lazy(() => import("../../games/animal-park/ui").then(m => ({ default: m.ParkResults })));
const CaptureResults = lazy(() => import("../../games/crown-capture/ui").then(m => ({ default: m.CaptureResults })));
const ZombieParty = lazy(() => import("../../games/zombie-survival/ui").then(m => ({ default: m.ZombieParty })));
const ZombieResults = lazy(() => import("../../games/zombie-survival/ui").then(m => ({ default: m.ZombieResults })));
const KitchenBrief = lazy(() => import("../../games/animal-kitchen/ui").then(m => ({ default: m.KitchenBrief })));
const KitchenModePicker = lazy(() => import("../../games/animal-kitchen/ui").then(m => ({ default: m.KitchenModePicker })));
const KitchenParty = lazy(() => import("../../games/animal-kitchen/ui").then(m => ({ default: m.KitchenParty })));
const KitchenResults = lazy(() => import("../../games/animal-kitchen/ui").then(m => ({ default: m.KitchenResults })));
const SymbolParty = lazy(() => import("../../games/symbol-survival/ui").then(m => ({ default: m.SymbolParty })));
const SymbolSetup = lazy(() => import("../../games/symbol-survival/ui").then(m => ({ default: m.SymbolSetup })));
const SymbolResults = lazy(() => import("../../games/symbol-survival/ui").then(m => ({ default: m.SymbolResults })));
const CardFan = lazy(() => import("../../packages/cards/ui").then(m => ({ default: m.CardFan })));
const CardSetup = lazy(() => import("../../packages/cards/ui").then(m => ({ default: m.CardSetup })));
const CardTable = lazy(() => import("../../packages/cards/ui").then(m => ({ default: m.CardTable })));

const hues: Record<PlayableGameId, string> = {
  "bird-count": "91",
  "forklift-frenzy": "174",
  "animal-park": "125",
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
  if (!socket.connected) return;
  socket.emit("command", name, value);
  unlock();
};
const searchText = (text: string) => text.toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

function Selection({ r }: { r: RoomView }) {
  const hasBots = r.seats.some((p) => p.bot);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<"all" | "arcade" | "cards">("all");
  const term = searchText(query.trim());
  const arcadeGames = category === "cards" ? [] : playableGameIds.filter(id =>
    searchText(games[id].title + " " + games[id].description).includes(term));
  const cardGames = category === "arcade" ? [] : Object.entries(cardCatalog).filter(([, entry]) =>
    searchText(entry.title).includes(term));
  const [cardGame, setCardGame] = useState<keyof typeof cardCatalog>();
  const [queue, setQueue] = useState<PlayableGameId[]>(["sumo"]),
    [rounds, setRounds] = useState(3);
  const [colorSeconds, setColorSeconds] = useState<number>(
    colorRules.defaultDuration,
  );
  const hasColor = queue.includes("color");
  const maxPlayers = Math.min(...queue.map(id => games[id].max));
  const singleTag = queue.length === 1 && (queue[0] === "animal-park" || queue[0] === "symbol-survival" || queue[0] === "forklift-frenzy" || queue[0] === "crown-capture" || queue[0] === "gift-thief" || queue[0] === "bomb-tag" || queue[0] === "animal-kart" || queue[0] === "animal-football" || queue[0] === "zombie" || queue[0] === "animal-kitchen");
  const birdSelected = queue.includes("bird-count");
  const roundOptions = singleTag ? [1] : hasColor ? colorRules.rounds : [1, 2, 3];
  const selectedRounds = singleTag || birdSelected ? 1 : roundOptions.some((n) => n === rounds) ? rounds : 3;
  const randomize = (size: number) => {
    const bag = playableGameIds.filter(id => games[id].max >= r.seats.length && (size === 1 || id !== "bird-count"));
    if (!bag.length) return;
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
        <div className="catalog-library">
          <div className="catalog-toolbar">
            <div className="catalog-categories" role="group" aria-label="Loại game">
              <button aria-pressed={category === "all"} onClick={() => setCategory("all")}>Tất cả</button>
              <button aria-pressed={category === "arcade"} onClick={() => setCategory("arcade")}>Mini game</button>
              <button aria-pressed={category === "cards"} onClick={() => setCategory("cards")}>Trò chơi bài</button>
            </div>
            <label className="catalog-search">
              <span>Tìm game</span>
              <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Tên trò chơi" />
            </label>
          </div>
          <div className="cards">
          {!arcadeGames.length && !cardGames.length && (
            <div className="catalog-empty" role="status">
              <p>Không tìm thấy trò chơi phù hợp.</p>
              <button className="secondary" onClick={() => { setQuery(""); setCategory("all"); }}>Xóa bộ lọc</button>
            </div>
          )}
          {cardGames.map(([key, entry]) => {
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
                  <Suspense fallback={null}><CardFan game={id} /></Suspense>
                </span>
                <strong>{entry.title}</strong>
                <small>Tú lơ khơ · 2–{entry.max} người</small>
              </button>
            );
          })}
          {arcadeGames.map((id) => (
            <button
              className={
                "game " + (!cardGame && queue[0] === id ? "selected" : "")
              }
              key={id}
              aria-pressed={!cardGame && queue[0] === id}
              style={{ "--hue": hues[id] } as CSSProperties}
              onClick={() => {
                setCardGame(undefined);
                setQueue(id === "bird-count" ? [id] : [id, ...queue.slice(1)]);
              }}
            >
              <span className="game-art" aria-hidden="true">
                <img
                  className="game-cover"
                  src={"/covers/" + id + ".webp"}
                  alt=""
                  width={720}
                  height={405}
                  loading="lazy"
                  decoding="async"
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
              {birdSelected ? <p>10 ván · Có ván phụ nếu hòa</p> : <label>
                Số hiệp mỗi trận
                <select
                  value={selectedRounds}
                  onChange={(e) => setRounds(+e.target.value)}
                >
                  {roundOptions.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>}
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
                        {playableGameIds.filter(id => id !== "bird-count").map((id) => (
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
            {r.seats.length > maxPlayers && (
              <p className="catalog-capacity" role="status">
                Thể thức đã chọn hỗ trợ tối đa {maxPlayers} người. Phòng đang có {r.seats.length} người.
              </p>
            )}
            <button
              className="primary wide"
              disabled={r.seats.length > maxPlayers}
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
  const [copy, setCopy] = useState<"idle" | "ok" | "failed">("idle");
  const [qrFailed, setQrFailed] = useState(false);
  const [qrAttempt, setQrAttempt] = useState(0);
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
          if (!document.execCommand("copy")) throw new Error();
        } finally {
          input.remove();
        }
      }
      setCopy("ok");
    } catch {
      setCopy("failed");
    }
  }
  return (
      <section className="connect-card">
        <div>
          <h2>Kết nối điện thoại</h2>
          <p>Quét QR bằng camera rồi nhập tên để vào phòng.</p>
        </div>
        {qrFailed ? <button className="secondary" onClick={() => {
          setQrFailed(false);
          setQrAttempt(attempt => attempt + 1);
        }}>Không tải được mã QR · Thử lại</button> : <img
          className="qr"
          src={"/qr/" + room.code + (qrAttempt ? "?retry=" + qrAttempt : "")}
          alt="QR vào phòng"
          onError={() => setQrFailed(true)}
          width={224}
          height={224}
        />}
        <div className="room-code" aria-label={"Mã phòng " + room.code}>
          {[...room.code].map((letter, i) => (
            <span key={i}>{letter}</span>
          ))}
        </div>
        <div className="share">
          <code>{room.url}</code>
          <button className="secondary compact" onClick={copyLink}>
            {copy === "ok" ? "Đã sao chép" : "Sao chép"}
          </button>
        </div>
        {copy === "failed" && <p role="status">Hãy bôi đen và sao chép liên kết bên trên.</p>}
        {new URL(room.url).hostname === "127.0.0.1" && (
          <p className="invite-warning" role="status">Chưa tìm thấy địa chỉ mạng nội bộ. Kiểm tra kết nối Wi-Fi hoặc LAN trên máy Party.</p>
        )}
        <details className="invite-help">
          <summary>Điện thoại chưa vào được?</summary>
          <p>Cho cả hai thiết bị vào cùng Wi-Fi. Mạng khách có thể chặn các thiết bị nhìn thấy nhau. Nếu Windows Firewall hỏi quyền, cho phép Party Arena trên mạng riêng.</p>
        </details>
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
              ? `${r.seats.filter(p => p.online).length} đã kết nối · ${ready} sẵn sàng`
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
                <small className="party-ping" data-quality={p.ping === undefined ? "unknown" : p.ping < 60 ? "good" : p.ping < 120 ? "fair" : "slow"}>
                  {p.ping === undefined ? "Chưa có số đo" : `${p.ping} ms · ${p.ping < 60 ? "Tốt" : p.ping < 120 ? "Vừa" : "Chậm"}`}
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
  useEffect(() => {
    if (r?.phase === "TUTORIAL" && !r.cardSettings &&
        !["animal-kitchen", "symbol-survival", "zombie", "bird-count"].includes(r.game))
      void loadBoard().then(board => board.loadRenderer(r.game)).catch(() => {});
  }, [r?.phase, r?.game, r?.cardSettings]);
  return <>
    <Suspense fallback={<main aria-busy="true"><p role="status">Đang tải màn chơi…</p></main>}>
      <HostScreen room={r} error={error} online={online} />
    </Suspense>
    <MatchAudio room={r} online={online} />
    {r && !online && <div className="party-reconnecting" role="status">Màn Party đang kết nối lại…</div>}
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
  if (r.game === "bird-count" && r.bird && ["COUNTDOWN", "PLAYING", "ROUND_RESULT", "FINAL_RESULT"].includes(r.phase))
    return <BirdParty room={r} command={cmd} />;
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
  const canStartWithBot = r.game === "animal-park" || r.game === "bird-count";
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
      {r.phase === "TUTORIAL" && <GameDemo key={r.cardSettings?.game ?? r.game} room={r} />}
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
          {r.game === "animal-park" && <ParkSelection room={r} />}
          {r.game === "sumo" && <SumoTutorial />}
          {r.game === "animal-kitchen" && <KitchenModePicker room={r} command={cmd} />}
          <p className="ready-hint">
            {r.seats.filter((p) => p.ready && p.online).length}/{r.seats.length}{" "}
            người sẵn sàng{r.seats.length < 2 && (canStartWithBot && r.seats.length === 1 ? " · Tự thêm một bot khi bắt đầu" : r.game === "bird-count" ? " · Kết nối ít nhất một tay cầm" : " · Cần ít nhất 2 người")}
          </p>
          <button
            className="primary"
            disabled={
              r.seats.length < (canStartWithBot && !r.seats[0]?.bot ? 1 : 2) || r.seats.some((p) => !p.ready || !p.online)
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
          {r.game === "animal-park" && r.parkResult ? <ParkResults room={r} /> : r.game === "symbol-survival" && r.symbolResult ? <SymbolResults room={r} /> : r.game === "forklift-frenzy" && r.forkliftResult ? <ForkliftResults room={r} /> : r.game === "crown-capture" && r.captureResult ? <CaptureResults room={r} /> : r.game === "gift-thief" && r.giftResult ? <GiftResults room={r} /> : r.game === "animal-kitchen" && r.kitchenResult ? <KitchenResults room={r} command={cmd} /> : r.game === "animal-football" && r.footballResult ? <FootballResults room={r} command={cmd} /> : r.game === "animal-kart" && r.kartResult ? <KartResults room={r} command={cmd} /> : r.game === "bomb-tag" && r.tagResult ? <BombResults room={r} /> : r.game === "sumo" && r.sumoResult ? (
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
class HostErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="host">
        <header className="topbar"><Brand /></header>
        <section className="brief">
          <h1>Không tải được màn hình phòng</h1>
          <p>Tải lại trang để mở lại phòng hiện tại.</p>
          <button className="primary" onClick={() => location.reload()}>Tải lại trang</button>
        </section>
      </main>
    ) : this.props.children;
  }
}

const fmt = (v: number) => Number((v || 0).toFixed(1));
const explicitHost =
  new URLSearchParams(location.search).get("mode") === "host";
if (!explicitHost && matchMedia("(orientation: portrait)").matches) {
  location.replace("/join");
} else {
  createRoot(document.getElementById("root")!).render(
    <HostErrorBoundary><App /></HostErrorBoundary>,
  );
}
