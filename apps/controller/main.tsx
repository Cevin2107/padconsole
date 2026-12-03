import type { ParkHud } from "../../games/animal-park";
import { Joystick, useJoystick } from "../../packages/shared/joystick";
import { useControllerInput } from "../../packages/shared/controller-input";
import { gameTutorial } from "../../packages/shared/game-tutorial";
import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import type { CaptureHud } from "../../games/crown-capture";
import type { SymbolHud } from "../../games/symbol-survival";
import type { GiftHud } from "../../games/gift-thief";
import type { KitchenHud } from "../../games/animal-kitchen";
import type { ZombieHud } from "../../games/zombie-survival";
import { LandscapeController } from "./landscape";
import { createRoot } from "react-dom/client";
import { useRoom, socket, sendControllerInput } from "../../packages/shared/client";
import { games } from "../../packages/shared/registry";
import { colors, isPartyWaiting, neutral, type Input } from "../../packages/shared/model";
import "../../packages/shared/style.css";
import { Avatar, Connection, ModeSwitch } from "../../packages/shared/chrome";
import "../../packages/shared/entry.css";
import { JoinRoom } from "./join";
import {
  rules as colorRules,
  territoryColors,
  territoryMarks,
} from "../../games/color-rush/config";
import { effect, unlock } from "../../packages/shared/audio";
import {
  sumoColors,
  sumoMarks,
  sumoRules,
} from "../../games/sumo-battle/config";
import { tagRules } from "../../games/bomb-tag";
import type { ForkliftHud } from "../../games/forklift-frenzy";
import type { FootballHud } from "../../games/animal-football";

import type { KartHud } from "../../games/animal-kart";
import "../../games/bomb-tag/style.css";
import "./controls.css";
import { cardCatalog } from "../../packages/cards/catalog";
const MapVote = lazy(() => import("../../packages/shared/map-vote").then(m => ({ default: m.MapVote })));
const ParkPad = lazy(() => import("../../games/animal-park/ui").then(m => ({ default: m.ParkPad })));
const CapturePad = lazy(() => import("../../games/crown-capture/ui").then(m => ({ default: m.CapturePad })));
const SymbolPad = lazy(() => import("../../games/symbol-survival/ui").then(m => ({ default: m.SymbolPad })));
const BirdPhone = lazy(() => import("../../games/bird-count/ui").then(m => ({ default: m.BirdPhone })));
const GiftPad = lazy(() => import("../../games/gift-thief/ui").then(m => ({ default: m.GiftPad })));
const KitchenPad = lazy(() => import("../../games/animal-kitchen/ui").then(m => ({ default: m.KitchenPad })));
const ZombiePhone = lazy(() => import("../../games/zombie-survival/ui").then(m => ({ default: m.ZombiePhone })));
const ForkliftPad = lazy(() => import("../../games/forklift-frenzy/ui").then(m => ({ default: m.ForkliftPad })));
const KartPad = lazy(() => import("../../games/animal-kart/ui").then(m => ({ default: m.KartPad })));
const FootballPad = lazy(() => import("../../games/animal-football/ui").then(m => ({ default: m.FootballPad })));
const FootballTeamPad = lazy(() => import("../../games/animal-football/ui").then(m => ({ default: m.FootballTeamPad })));
const Wrestler = lazy(() => import("../../games/sumo-battle/ui").then(m => ({ default: m.Wrestler })));
const CardPhone = lazy(() => import("../../packages/cards/ui").then(m => ({ default: m.CardPhone })));

function Pad({
  action,
  cool,
  item,
  layout,
  territory,
  sumo,
  tag,
}: {
  action: string;
  cool: number;
  item: string;
  layout?: "dpad" | "steer";
  territory?: boolean;
  sumo?: boolean;
  tag?: boolean;
}) {
  const input = useRef<Input>(neutral()),
    button = useRef(-1);
  const last = useRef(-Infinity),
    fingers = useRef(new Map<number, [number, number]>());
  const send = () => {
    if (socket.connected) {
      sendControllerInput({ ...input.current });
      last.current = performance.now();
    }
  };
  const joystick = useJoystick((x, y, edge) => {
    input.current.x = x;
    input.current.y = y;
    if (edge) send();
  });
  const lastCool = useRef(0);
  useEffect(() => {
    if ((territory || sumo) && lastCool.current > 0 && cool <= 0) effect(570);
    lastCool.current = cool;
  }, [cool, territory, sumo]);
  function reset() {
    fingers.current.clear();
    input.current = neutral();
    joystick.reset();
    button.current = -1;

    send();
  }
  useControllerInput(() => {
    if (performance.now() - last.current >= 48) send();
  }, reset);
  const releaseButton = (e: React.PointerEvent) => {
    if (button.current === e.pointerId) {
      button.current = -1;
      input.current.action = false;
      send();
    }
  };
  function keyPad(label: string, x: number, y: number) {
    const apply = () => {
      let sx = 0,
        sy = 0;
      for (const [a, b] of fingers.current.values()) {
        sx += a;
        sy += b;
      }
      input.current.x = Math.sign(sx);
      input.current.y = Math.sign(sy);
      send();
    };
    const release = (e: React.PointerEvent) => {
      if (fingers.current.delete(e.pointerId)) apply();
    };
    return (
      <button
        className="direction"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, [x, y]);
          apply();
        }}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        {label}
      </button>
    );
  }
  const directions = (
    <div className="direction-grid">
      {keyPad("←", -1, 0)}
      {keyPad("→", 1, 0)}
      {keyPad(layout === "steer" ? "GA" : "↑", 0, -1)}
      {keyPad(layout === "steer" ? "PHANH" : "↓", 0, 1)}
    </div>
  );
  if (layout === "steer") return <div className="pad">{directions}</div>;
  return (
    <div className={"pad" + (!layout ? " pad-split joystick-split" : "")}>
      {layout === "dpad" ? (
        directions
      ) : (
        <Joystick {...joystick.props} />
      )}
      <div className="controller-actions">
        {action && (
          <button
            className="dash"
            style={
              territory || sumo || tag
                ? ({
                    "--dash-progress":
                      Math.max(
                        0,
                        1 -
                          cool /
                            (tag ? tagRules.cooldown : sumo
                              ? sumoRules.dashCooldown
                              : colorRules.dashCooldown),
                      ) *
                        100 +
                      "%",
                  } as React.CSSProperties)
                : undefined
            }
            onPointerDown={(e) => {
              if (button.current !== -1 || (tag && cool > 0.001)) return;
              button.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              input.current.action = true;
              if (territory || sumo) unlock();
              send();
              if (cool <= 0) navigator.vibrate?.(20);
            }}
            onPointerUp={releaseButton}
            onLostPointerCapture={releaseButton}
            onPointerCancel={releaseButton}
          >
            {action}
            <small>{cool > 0 ? cool.toFixed(1) + " s" : "Sẵn sàng"}</small>
            {item}
          </button>
        )}
      </div>
    </div>
  );
}
const controllerSubtitles: Partial<Record<keyof typeof games, string>> = {
  "symbol-survival": "Nhìn màn hình chung để tìm ký hiệu",
  "forklift-frenzy": "Nâng pallet và đưa vào ô giao hàng",
  "crown-capture": "Giữ vương miện để ghi điểm",
  "gift-thief": "Mang quà về kho của bạn",
  sumo: "Trụ lại trên võ đài",
  color: "Di chuyển để chiếm ô",
  "bomb-tag": "Giữ khoảng cách với người cầm bom",
  "animal-kart": "Lái, tăng tốc và ôm cua",
  "animal-football": "Phối hợp để ghi bàn",
  "animal-kitchen": "Chuẩn bị món theo đơn",
};

function App() {
  const { room: r, id, online, ms, hint, error, exitNotice, hand } = useRoom("player");
  useEffect(() => {
    const controls = ".joystick-split, .active-phone .pad, .card-phone button";
    function suppressLongPress(event: Event) {
      if (event.target instanceof Element && event.target.closest(controls))
        event.preventDefault();
    }
    const events = ["contextmenu", "selectstart", "dragstart"] as const;
    for (const name of events) document.addEventListener(name, suppressLongPress, true);
    return () => {
      for (const name of events) document.removeEventListener(name, suppressLongPress, true);
    };
  }, []);
  const [packet, setHud] = useState<{
    roundKey?: number;
    alive: boolean;
    cool: number;
    item: string;
    owned?: number;
    rank?: number;
    score?: number;
    total?: number;
    remaining?: number;
    impact?: number;
    carrying?: boolean;
    park?: ParkHud;
    capture?: CaptureHud;
    symbol?: SymbolHud;
    gift?: GiftHud;
    kitchen?: KitchenHud;
    forklift?: ForkliftHud;
    kart?: KartHud;
    football?: FootballHud;
    zombie?: ZombieHud;
    t?: number;
  }>({ alive: true, cool: 0, item: "" });
  useEffect(() => {
    socket.on("hud", setHud);
    return () => {
      socket.off("hud", setHud);
    };
  }, []);
  const hud = packet.roundKey === r?.roundKey ? packet : { alive: true, cool: 0, item: "" };
  const lastImpact = useRef(-1);
  useEffect(() => {
    if (r?.game === "bomb-tag" && hud.carrying && r.phase === "PLAYING") navigator.vibrate?.(45);
  }, [hud.carrying, r?.game, r?.phase]);
  useEffect(() => {
    const hit = hud.impact ?? -1;
    if (r?.game === "sumo" && hit >= 0 && hit !== lastImpact.current)
      navigator.vibrate?.(32);
    lastImpact.current = hit;
  }, [hud.impact, r?.game]);
  function content() {
  if (!r) return <JoinRoom hint={hint} online={online} error={error} exitNotice={exitNotice} />;
  const me = r.seats.find((p) => p.id === id);
  if (!me) return <main>Đang nhận ghế…</main>;
  if (r.game === "bird-count" && r.bird && ["COUNTDOWN", "PLAYING", "ROUND_RESULT", "FINAL_RESULT"].includes(r.phase))
    return <BirdPhone key={r.bird.key} room={r} me={me} online={online} />;
  if (r.phase === "FOOTBALL_TEAMS") return <main className="phone"><FootballTeamPad room={r} id={id} /></main>;
  if (r.phase === "FOOTBALL_MODE" || r.phase === "FOOTBALL_LINEUP") return <main className="phone waiting-phone"><section className="brief phone-state"><h1>{r.phase === "FOOTBALL_MODE" ? "Chủ phòng đang chọn chế độ" : "Đội hình đã sẵn sàng"}</h1><p>Animal Football · Phòng {r.code}</p></section></main>;
  if (r.phase === "MAP_VOTE") return <main className="phone map-vote-phone"><MapVote room={r} player={id} online={online} /></main>;
  if (r.cardSettings && ["COUNTDOWN", "PLAYING", "ROUND_RESULT", "FINAL_RESULT"].includes(r.phase))
    return <CardPhone room={r} hand={hand} id={id} online={online} />;
  if (r.game === "zombie" && ["COUNTDOWN","PLAYING","TIME_UP","ROUND_RESULT","FINAL_RESULT"].includes(r.phase))
    return <ZombiePhone room={r} me={me} hud={hud.zombie} time={hud.t ?? 0} cool={hud.cool} online={online} />;
  const kart = r.game === "animal-kart";
  const football = r.game === "animal-football";
  const driving = kart && online && !r.paused && (r.phase === "COUNTDOWN" || r.phase === "PLAYING");
  const controllerActive =
    online &&
    !r.paused &&
    (r.phase === "COUNTDOWN" || (r.phase === "PLAYING" && hud.alive));
  const playing = driving || (r.phase === "PLAYING" && !r.paused && online && hud.alive);
  const territory = r.game === "color";
  const sumo = r.game === "sumo";
  const tag = r.game === "bomb-tag";
  const ready = isPartyWaiting(r.phase);
  const tutorial = gameTutorial(r);
  const urgent = (tag && hud.carrying) || hud.symbol?.warning || Boolean(hud.gift?.alert) || hud.forklift?.unstable;
  const subtitle = r.phase === "COUNTDOWN" ? "Chuẩn bị vào trận"
    : tag && hud.carrying ? "Đang giữ bom · chạm đối thủ để chuyền"
    : hud.symbol?.warning ? "Sắp sập sàn"
    : hud.gift?.alert ? "Kho quà đang bị cướp"
    : hud.forklift?.unstable ? "Xe mất thăng bằng"
    : hud.capture?.carrying ? "Bạn đang giữ vương miện"
    : hud.kart?.finalLap ? "Vòng đua cuối"
    : controllerSubtitles[r.game];
  return (
    <main
      className={"phone " + (controllerActive ? "active-phone" : "waiting-phone")}
      data-game={controllerActive ? r.game : undefined}
      data-tag-carrying={tag && playing && hud.carrying}
      style={
        {
          "--seat-color": territory
            ? territoryColors[id]
            : sumo
              ? sumoColors[id]
              : colors[id],
        } as React.CSSProperties
      }
    >
      <header className="topbar">
        <div className="phone-player">
          {sumo ? (
            <Wrestler id={me.avatar ?? id} />
          ) : (
            <Avatar id={me.avatar ?? id} />
          )}
          <b title={me.name}>
            {playing && territory && territoryMarks[id] + " "}
            {playing && sumo && sumoMarks[id] + " "}
            {me.name}
          </b>
        </div>
        {controllerActive && subtitle && <div className="controller-heading" data-urgent={!!urgent}>
          <strong>{games[r.game].title}</strong>
          <span>{subtitle}</span>
        </div>}
        <Connection online={online}>
          {online ? (ms === undefined ? "Đã kết nối" : ms + " ms") : "Đang kết nối lại"}
        </Connection>
        {!controllerActive && <ModeSwitch role="player" />}
      </header>
        {r.game === "animal-park" && controllerActive ? <ParkPad hud={hud.park} /> : r.game === "symbol-survival" && controllerActive ? <SymbolPad hud={hud.symbol} /> : r.game === "forklift-frenzy" && controllerActive ? <ForkliftPad hud={hud.forklift} /> : r.game === "crown-capture" && controllerActive ? <CapturePad hud={hud.capture} /> : r.game === "gift-thief" && controllerActive ? <GiftPad hud={hud.gift} /> : r.game === "animal-kitchen" && r.phase === "KITCHEN_BRIEF" ? <div className="phone-state"><h1>Chuẩn bị vào bếp</h1><p>Xem thực đơn và sơ đồ trên màn hình chung.</p></div> : r.game === "animal-kitchen" && controllerActive ? <KitchenPad hud={hud.kitchen} /> : football && controllerActive ? <FootballPad hud={hud.football} /> : driving ? <KartPad room={r} hud={r.phase === "COUNTDOWN" ? undefined : hud.kart} /> : controllerActive ? (
          <>
            {!subtitle && <div className="playing-caption">{games[r.game].title}</div>}
            {tag && <div className="tag-pad-status" data-carrying={hud.carrying} data-critical={!!hud.remaining && hud.remaining <= 5}>
              <span>{hud.carrying ? "BẠN ĐANG GIỮ BOM!" : hud.remaining ? "Né người đang giữ bom" : "Chuẩn bị vòng tiếp theo"}</span>
              {!!hud.remaining && <><strong>{hud.remaining} s</strong><i aria-hidden="true" style={{ width: `${Math.min(20, hud.remaining) * 5}%` }} /></>}
            </div>}
            {sumo && (
              <div className="paint-pad-stats">
                <b>{hud.score ?? 0} điểm</b>
                <span>
                  Hiệp {r.round}/{r.rounds}
                </span>
              </div>
            )}
            {territory && (
              <div className="paint-pad-stats">
                <b>{hud.score ?? 0} điểm</b>
                <span>
                  {hud.owned ?? 0} ô ·{" "}
                  {Math.round((100 * (hud.owned ?? 0)) / (hud.total || 1))}%
                </span>
                <span>Hạng {hud.rank ?? 1}</span>
                <span>
                  Hiệp {r.round} · {hud.remaining ?? r.colorSeconds ?? 60}s
                </span>
              </div>
            )}
            <Pad
              layout={games[r.game].pad}
              action={games[r.game].action}
              cool={hud.cool}
              item={hud.item}
              territory={territory}
              sumo={sumo}
              tag={tag}
            />
          </>
        ) : (
          <section className="brief phone-state">
            <div className="avatar-disc">
              <Avatar id={me.avatar ?? id} />
            </div>
            <h1>
              {tag && r.tagResult?.winner === id && r.phase.endsWith("RESULT") ? "🎉 Bạn chiến thắng!" :
              tag && r.phase === "PLAYING" && !hud.alive && online ? "Bạn đã bị loại · Xem tiếp trên TV" : !online
                ? "Đang kết nối lại"
                : r.paused
                  ? "Tạm dừng"
                  : r.phase === "PLAYING"
                    ? "Khán giả · Theo dõi TV"
                    : r.phase === "COUNTDOWN"
                      ? r.count || "GO!"
                      : r.phase.endsWith("RESULT")
                        ? "Kết quả trên TV"
                        : r.phase === "TIME_UP"
                          ? "Hết giờ"
                          : r.phase === "TUTORIAL"
                            ? r.cardSettings ? cardCatalog[r.cardSettings.game]?.title : games[r.game]?.title
                            : r.phase === "GAME_SELECTION"
                              ? "Chủ phòng đang chọn game"
                              : "Đã vào phòng"}
            </h1>
            <p>
              {r.phase === "TUTORIAL"
                ? r.cardSettings ? cardCatalog[r.cardSettings.game]?.hint : tutorial?.goal ?? games[r.game]?.description
                : "Ghế " + (id + 1) + " · Phòng " + r.code}
            </p>
            {r.phase === "TUTORIAL" && !r.cardSettings && tutorial && <><ul className="game-control-guide">{tutorial.controls.map(control => <li key={control}>{control}</li>)}</ul>{tutorial.setup && <p>{tutorial.setup}</p>}</>}
            {r.phase === "TUTORIAL" && !r.cardSettings && r.game === "animal-park" && <p>Chủ phòng chọn thế giới và màn chơi trên màn hình Party.</p>}
            {ready && online && (
              <button
                className={(me.ready ? "secondary" : "primary") + " wide"}
                aria-pressed={me.ready}
                onClick={() => socket.emit("ready", !me.ready)}
              >
                {me.ready ? "Hủy sẵn sàng" : "Sẵn sàng"}
              </button>
            )}
            {ready && me.ready && <small>Đang chờ chủ phòng bắt đầu.</small>}
            {ready && (
              <button
                className="secondary compact leave-party"
                disabled={!online}
                onClick={() => socket.emit("leaveRoom")}
              >
                Rời phòng
              </button>
            )}
          </section>
        )}
      {error && (
        <p role="status" className="error">
          {error}
        </p>
      )}
    </main>
  );
  }

  const arcade = !!r && !r.cardSettings;
  const preparing = arcade && ["GAME_SELECTION", "TUTORIAL", "KITCHEN_BRIEF", "COUNTDOWN"].includes(r.phase);
  const alive = r?.game === "zombie"
    ? ["countdown", "battle"].includes(hud.zombie?.stage ?? "") && (hud.zombie?.state.hp ?? 100) > 0
    : hud.alive;
  const playing = arcade && online && !r.paused &&
    (r.phase === "COUNTDOWN" || (r.phase === "PLAYING" && (alive || r.game === "bird-count")));
  return <LandscapeController preparing={preparing} playing={playing}>{content()}</LandscapeController>;
}
class ControllerErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <main className="phone waiting-phone">
          <section className="brief phone-state">
            <h1>Đã xảy ra lỗi hiển thị</h1>
            <p>Vui lòng tải lại trang để tiếp tục điều khiển.</p>
            <button className="primary wide" onClick={() => location.reload()}>
              Tải lại trang
            </button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

createRoot(document.getElementById("root")!).render(
  <ControllerErrorBoundary>
    <Suspense fallback={<main className="phone" aria-busy="true"><p role="status">Đang tải tay cầm…</p></main>}>
      <App />
    </Suspense>
  </ControllerErrorBoundary>,
);
