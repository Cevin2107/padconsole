import React, { useEffect, useRef, useState } from "react";
import { LandscapeController } from "./landscape";
import { createRoot } from "react-dom/client";
import { useRoom, socket } from "../../packages/shared/client";
import { games } from "../../packages/shared/registry";
import { colors, neutral, type Input } from "../../packages/shared/model";
import "../../packages/shared/style.css";
import { Avatar, Brand, Connection } from "../../packages/shared/chrome";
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
import { Wrestler } from "../../games/sumo-battle/ui";
let inputSequence = 0;
function Pad({
  action,
  cool,
  item,
  layout,
  territory,
  sumo,
}: {
  action: string;
  cool: number;
  item: string;
  layout?: "dpad" | "steer";
  territory?: boolean;
  sumo?: boolean;
}) {
  const input = useRef<Input>(neutral()),
    stick = useRef(-1),
    button = useRef(-1),
    knob = useRef<HTMLSpanElement>(null);
  const last = useRef(-Infinity),
    fingers = useRef(new Map<number, [number, number]>());
  const send = () => {
    if (socket.connected) {
      socket.volatile.emit("input", { ...input.current, seq: ++inputSequence });
      last.current = performance.now();
    }
  };
  const lastCool = useRef(0);
  useEffect(() => {
    if ((territory || sumo) && lastCool.current > 0 && cool <= 0) effect(570);
    lastCool.current = cool;
  }, [cool, territory, sumo]);
  function reset() {
    fingers.current.clear();
    input.current = neutral();
    stick.current = button.current = -1;
    if (knob.current) knob.current.style.transform = "translate(0,0)";
    send();
  }
  useEffect(() => {
    const timer = setInterval(() => {
      if (performance.now() - last.current >= 48) send();
    }, 50);
    window.addEventListener("blur", reset);
    document.addEventListener("visibilitychange", reset);
    return () => {
      clearInterval(timer);
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", reset);
      reset();
    };
  }, []);
  function point(e: React.PointerEvent<HTMLDivElement>) {
    if (stick.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect(),
      x = (e.clientX - b.left - b.width / 2) / (b.width * 0.34),
      y = (e.clientY - b.top - b.height / 2) / (b.height * 0.34),
      l = Math.max(1, Math.hypot(x, y));
    input.current.x = x / l;
    input.current.y = y / l;
    if (knob.current)
      knob.current.style.transform =
        "translate(" +
        (x / l) * b.width * 0.29 +
        "px," +
        (y / l) * b.height * 0.29 +
        "px)";
  }
  const releaseStick = (e: React.PointerEvent) => {
    if (e.pointerId === stick.current) {
      stick.current = -1;
      input.current.x = input.current.y = 0;
      if (knob.current) knob.current.style.transform = "translate(0,0)";
      send();
    }
  };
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
    <div className={"pad" + (!action ? " pad-solo" : "")}>
      {layout === "dpad" ? (
        directions
      ) : (
        <div
          aria-label="Joystick"
          className="stick"
          onPointerDown={(e) => {
            if (stick.current !== -1) return;
            stick.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            point(e);
            send();
          }}
          onPointerMove={point}
          onLostPointerCapture={releaseStick}
          onPointerUp={releaseStick}
          onPointerCancel={releaseStick}
        >
          <span ref={knob} />
        </div>
      )}
      {action && (
        <button
          className="dash"
          style={
            territory || sumo
              ? ({
                  "--dash-progress":
                    Math.max(
                      0,
                      1 -
                        cool /
                          (sumo
                            ? sumoRules.dashCooldown
                            : colorRules.dashCooldown),
                    ) *
                      100 +
                    "%",
                } as React.CSSProperties)
              : undefined
          }
          onPointerDown={(e) => {
            if (button.current !== -1) return;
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
  );
}
function App() {
  const { room: r, id, online, ms, hint, error } = useRoom("player");
  const [name, setName] = useState(sessionStorage.getItem("arena.name") || ""),
    [code, setCode] = useState(hint),
    [hud, setHud] = useState<{
      alive: boolean;
      cool: number;
      item: string;
      owned?: number;
      rank?: number;
      score?: number;
      total?: number;
      remaining?: number;
      impact?: number;
    }>({ alive: true, cool: 0, item: "" });
  useEffect(() => {
    socket.on("hud", setHud);
    return () => {
      socket.off("hud", setHud);
    };
  }, []);
  const lastImpact = useRef(-1);
  useEffect(() => {
    const hit = hud.impact ?? -1;
    if (r?.game === "sumo" && hit >= 0 && hit !== lastImpact.current)
      navigator.vibrate?.(32);
    lastImpact.current = hit;
  }, [hud.impact, r?.game]);
  if (!r)
    return (
      <main className="phone join-phone">
        <header className="topbar">
          <Brand />
        </header>
        <div className="phone-intro">
          <div className="avatar-disc">
            <Avatar id={2} />
          </div>
          <h1>Vào đấu trường</h1>
          <p>Nhập mã đang hiển thị trên TV để dùng điện thoại làm tay cầm.</p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem("arena.name", name);
            socket.emit("hello", {
              role: "player",
              code: code.toUpperCase(),
              name,
            });
          }}
        >
          <label>
            Mã phòng
            <input
              value={code}
              required
              maxLength={5}
              minLength={5}
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              onChange={(e) =>
                setCode(e.target.value.toUpperCase().replace(/[^A-Z2-9]/g, ""))
              }
            />
          </label>
          <label>
            Tên người chơi
            <input
              value={name}
              required
              maxLength={20}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button
            className="primary wide"
            disabled={code.length !== 5 || !name.trim()}
          >
            Vào phòng
          </button>
        </form>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </main>
    );
  const me = r.seats.find((p) => p.id === id);
  if (!me) return <main>Đang nhận ghế…</main>;
  const playing = r.phase === "PLAYING" && !r.paused && online && hud.alive;
  const territory = r.game === "color";
  const sumo = r.game === "sumo";
  const ready = ["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(r.phase);
  return (
    <main
      className={"phone " + (playing ? "active-phone" : "waiting-phone")}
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
          {sumo ? <Wrestler id={id} /> : <Avatar id={id} />}
          <b>
            {territory && territoryMarks[id] + " "}
            {sumo && sumoMarks[id] + " "}
            {me.name}
          </b>
        </div>
        <Connection online={online}>
          {online ? (ms ? ms + " ms" : "Đã kết nối") : "Đang kết nối lại"}
        </Connection>
      </header>
      {playing ? (
        <LandscapeController>
          <div className="playing-caption">{games[r.game].title}</div>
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
          />
        </LandscapeController>
      ) : (
        <section className="brief phone-state">
          <div className="avatar-disc">
            <Avatar id={id} />
          </div>
          <h1>
            {!online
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
                          ? games[r.game].title
                          : "Đã vào phòng"}
          </h1>
          <p>
            {r.phase === "TUTORIAL"
              ? games[r.game].description
              : "Ghế " + (id + 1) + " · Phòng " + r.code}
          </p>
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
createRoot(document.getElementById("root")!).render(<App />);
