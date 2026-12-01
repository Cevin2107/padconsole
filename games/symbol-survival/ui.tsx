import { useEffect, useRef, useState } from "react";
import { Avatar } from "../../packages/shared/chrome";
import { socket } from "../../packages/shared/client";
import { useControllerInput } from "../../packages/shared/controller-input";
import { Joystick, useJoystick } from "../../packages/shared/joystick";
import {
  neutral,
  type Input,
  type RoomView,
  type World,
} from "../../packages/shared/model";
import { newWorld } from "../../packages/shared/physics";
import { effect, music } from "../../packages/shared/audio";
import {
  defaultSettings,
  finalRound,
  difficulties,
  maps,
  startingGrid,
  symbols,
  type SymbolSettings,
} from "./config";
import { reveal, setupSymbol, symbolSurvival, type SymbolHud } from "./index";
import { makePainter } from "./render";
import "./style.css";

const status = {
  standby: "CHUẨN BỊ",
  move: "DI CHUYỂN",
  warning: "SẮP SẬP SÀN",
  collapse: "SÀN ĐANG SẬP",
  restoring: "ĐANG NÂNG SÀN",
  showdown: "SO TÀI CUỐI",
};
const sound = {
  standby: [330],
  move: [480, 720],
  warning: [490, 490, 550],
  collapse: [240, 110, 75],
  restoring: [150, 190, 280],
  showdown: [310, 430, 600],
};

export function SymbolPreview({
  settings = defaultSettings,
  players = 8,
}: {
  settings?: SymbolSettings;
  players?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [target, setTarget] = useState(0);
  useEffect(() => {
    const seats = Array.from({ length: players }, (_, id) => ({
      id,
      name: "",
      ready: false,
      online: false,
    }));
    const w = newWorld(seats, "Đảo nổi", 609, symbolSurvival);
    setupSymbol(w, settings);
    reveal(w);
    setTarget(w.symbol!.target);
    w.players = [];
    makePainter(canvas.current!)(w, 0);
  }, [settings, players]);
  return (
    <div className="symbol-preview">
      <canvas ref={canvas} width={480} height={270} aria-hidden="true" />
      <strong>
        TÌM KÝ HIỆU NÀY{" "}
        <em style={{ color: symbols[target].color }}>{symbols[target].mark}</em>
      </strong>
    </div>
  );
}

export function SymbolParty({
  room,
}: {
  room: RoomView;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World>();
  const frozen = useRef(true);
  frozen.current = room.paused || room.phase !== "PLAYING";
  useEffect(() => {
    const paint = makePainter(canvas.current!);
    let previous: World | undefined,
      latest: World | undefined,
      received = 0,
      frame = 0;
    function update(w: World) {
      if (!w.symbol) return;
      previous = latest;
      latest = w;
      received = performance.now();
      setWorld(w);
    }
    function draw(now: number) {
      if (latest) {
        const predict = !frozen.current && !latest.done;
        const fraction = Math.min(1, Math.max(0, (now - received) / 34));
        const current =
          previous && predict && previous.roundKey === latest.roundKey
            ? {
                ...latest,
                players: latest.players.map((p, i) => {
                  const old = previous!.players[i];
                  return old?.id === p.id && old.alive === p.alive
                    ? {
                        ...p,
                        x: old.x + (p.x - old.x) * fraction,
                        y: old.y + (p.y - old.y) * fraction,
                      }
                    : p;
                }),
              }
            : latest;
        paint(
          current,
          latest.t +
            (predict
              ? Math.min(0.05, Math.max(0, (now - received) / 1000))
              : 0),
        );
      }
      frame = requestAnimationFrame(draw);
    }
    socket.on("world", update);
    frame = requestAnimationFrame(draw);
    return () => {
      socket.off("world", update);
      cancelAnimationFrame(frame);
    };
  }, []);
  const s = world?.symbol;
  const phase = s?.phase ?? "standby";
  const urgent = phase === "showdown" || (s?.round ?? 0) >= 5;
  useEffect(() => {
    if (!room.paused && room.phase === "PLAYING") return music(urgent, false);
  }, [room.paused, room.phase, urgent]);
  useEffect(() => {
    if (room.paused) return;
    if (room.phase === "COUNTDOWN") effect(330 + (3 - room.count) * 95);
    if (room.phase !== "PLAYING") return;
    const timers = sound[phase].map((note, i) =>
      window.setTimeout(
        () => effect(note),
        i * (phase === "warning" ? 230 : 100),
      ),
    );
    return () => timers.forEach(window.clearTimeout);
  }, [room.phase, room.paused, room.count, phase, s?.round]);
  const target = s && symbols[s.target];
  const remaining = s && world ? Math.max(0, s.until - world.t) : 0;
  const timed = phase === "move" || phase === "warning";
  const showdown = phase === "showdown";
  const duration = s ? s.until - s.at : 1;
  const live =
    world?.players.filter((p) => p.alive).length ?? room.seats.length;
  const lastOut =
    world?.players
      .filter((p) => !p.alive && world.t - p.outAt < 0.85)
      .map((p) => p.name) ?? [];
  const settings = s?.settings ?? room.symbolSettings ?? defaultSettings;
  return (
    <main className="symbol-party" data-phase={phase}>
      <canvas
        ref={canvas}
        width={1600}
        height={900}
        aria-label="Đấu trường Sàn Ký Hiệu"
      />
      <div className="symbol-overlay">
        <header className="symbol-round">
          <small>VÒNG</small>
          <b>
            {s?.round ?? 0}
            <small>/{finalRound}</small>
          </b>
          <span>{difficulties[settings.difficulty].name}</span>
        </header>
        <header className="symbol-alive">
          <small>CÒN LẠI</small>
          <b>
            {live}
            <sup>/{room.seats.length}</sup>
          </b>
        </header>
        <div className="symbol-led">
          <small>
            {timed
              ? "TÌM KÝ HIỆU NÀY"
              : showdown
                ? "SO TÀI CUỐI"
                : maps[settings.map].name.toUpperCase()}
          </small>
          <div className="symbol-led-center">
            {timed ? (
              <>
                <strong
                  className="symbol-mark"
                  style={{ color: target?.color }}
                >
                  {target?.mark}
                </strong>
                <b>
                  {remaining.toFixed(1)}
                  <small>s</small>
                </b>
              </>
            ) : showdown ? (
              <b>
                {remaining.toFixed(1)}
                <small>s</small>
              </b>
            ) : (
              <strong>
                {room.phase === "COUNTDOWN" ? room.count : status[phase]}
              </strong>
            )}
          </div>
          {(timed || showdown) && (
            <>
              <div className="symbol-progress">
                <i
                  style={{
                    width: (remaining / duration) * 100 + "%",
                  }}
                />
              </div>
              <span>
                {showdown
                  ? s && s.scale < 1
                    ? "Ô ĐANG THU HẸP"
                    : "SẬP TOÀN BỘ SÀN KHI HẾT GIỜ"
                  : status[phase]}
              </span>
            </>
          )}
        </div>
        {lastOut.length > 0 && (
          <div className="symbol-out">{lastOut.join(", ")} · Bị loại</div>
        )}
        <div className="symbol-roster">
          {room.seats.map((p) => (
            <span
              key={p.id}
              data-out={
                world?.players.find((q) => q.id === p.id)?.alive === false
              }
            >
              <Avatar id={p.avatar ?? p.id} />
              <b>{p.name}</b>
            </span>
          ))}
        </div>
      </div>
    </main>
  );
}

export function SymbolSetup({
  room,
  command,
}: {
  room: RoomView;
  command: (name: string, value: unknown) => void;
}) {
  const settings = room.symbolSettings ?? defaultSettings;
  const { cols, rows } = startingGrid;
  const set = (patch: Partial<SymbolSettings>) =>
    command("symbolSettings", { ...settings, ...patch });
  return (
    <div className="symbol-settings">
      <SymbolPreview settings={settings} players={room.seats.length} />
      <b className="symbol-deck-size">
        {room.seats.length} người · {cols * rows} ô khởi đầu ({cols} × {rows})
      </b>
      <p>
        Trụ lại qua tối đa {finalRound} lần sập. Nếu cùng rơi ở lần cuối, đồng
        hạng.
      </p>
      <div className="symbol-steps">
        <span>
          <b>X</b> Nhìn ký hiệu
        </span>
        <span>
          <b>⇢</b> Chạy đến ô đúng
        </span>
        <span>
          <b>↓</b> Tránh ô sụp
        </span>
        <span>
          <b>➜</b> LƯỚT / ĐẨY
        </span>
      </div>
      <label>
        Độ khó{" "}
        <select
          value={settings.difficulty}
          onChange={(e) =>
            set({ difficulty: e.target.value as SymbolSettings["difficulty"] })
          }
        >
          {Object.entries(difficulties).map(([id, difficulty]) => (
            <option key={id} value={id}>
              {difficulty.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Bản đồ{" "}
        <select
          value={settings.map}
          onChange={(e) =>
            set({ map: e.target.value as SymbolSettings["map"] })
          }
        >
          {Object.entries(maps).map(([id, map]) => (
            <option key={id} value={id}>
              {map.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        <input
          type="checkbox"
          checked={settings.controllerSymbol}
          onChange={(e) => set({ controllerSymbol: e.target.checked })}
        />{" "}
        Hiện ký hiệu trên tay cầm
      </label>
    </div>
  );
}

export function SymbolPad({ hud }: { hud?: SymbolHud }) {
  const input = useRef<Input>(neutral());
  const edge = () => {
    if (socket.connected) socket.emit("input", input.current);
  };
  const send = () => {
    if (hud?.alive !== false && socket.connected)
      socket.volatile.emit("input", input.current);
  };
  const stick = useJoystick((x, y, instant) => {
    Object.assign(input.current, { x, y });
    if (instant) edge();
  });
  useControllerInput(send, () => {
    input.current = neutral();
    stick.reset();
    edge();
  });
  const { warning, struck, landedPush, alive } = hud ?? {};
  useEffect(() => {
    if (warning) navigator.vibrate?.(30);
  }, [warning]);
  useEffect(() => {
    if (struck) navigator.vibrate?.(65);
  }, [struck]);
  useEffect(() => {
    if (landedPush && landedPush > 0) navigator.vibrate?.(30);
  }, [landedPush]);
  useEffect(() => {
    if (alive !== false) return;
    input.current = neutral();
    edge();
    navigator.vibrate?.([100, 45, 100]);
  }, [alive]);
  if (alive === false)
    return (
      <div className="phone-state symbol-spectator">
        <h1>Đang xem</h1>
        <p>
          {hud?.players} người còn lại · Vượt qua {hud?.rounds} lượt
        </p>
      </div>
    );
  return (
    <div className="symbol-pad">
      <div className="symbol-pad-info">
        <b>Vòng {hud?.round ?? 0}</b>
        <span>{hud?.players ?? "–"} còn lại</span>
        {hud?.target !== undefined && (
          <strong style={{ color: symbols[hud.target].color }}>
            {symbols[hud.target].mark}
          </strong>
        )}
      </div>
      <div className="pad-split joystick-split">
        <Joystick {...stick.props} />
        <div className="symbol-actions">
          {(
            [
              { key: "sprint", label: "LƯỚT", cooldown: hud?.dash },
              { key: "drift", label: "ĐẨY", cooldown: hud?.push },
            ] as const
          ).map(({ key, label, cooldown }) => {
            const release = () => {
              if (input.current[key]) {
                input.current[key] = false;
                edge();
              }
            };
            return (
              <button
                key={key}
                type="button"
                aria-disabled={!!cooldown}
                onPointerDown={(e) => {
                  if (cooldown || input.current[key]) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  input.current[key] = true;
                  edge();
                }}
                onPointerUp={release}
                onPointerCancel={release}
                onLostPointerCapture={release}
              >
                <b>{label}</b>
                <small>
                  {cooldown ? cooldown.toFixed(1) + " s" : "Sẵn sàng"}
                </small>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function SymbolResults({
  room,
}: {
  room: RoomView;
}) {
  useEffect(() => {
    const timers = [392, 523, 659, 784].map((tone, i) =>
      window.setTimeout(() => effect(tone), i * 110),
    );
    return () => timers.forEach(window.clearTimeout);
  }, []);
  const ranks = room.symbolResult ?? [];
  const winners = ranks.filter((p) => p.place === 1);
  const name = (id: number) => room.seats.find((p) => p.id === id)?.name;
  const avatar = (id: number) =>
    room.seats.find((p) => p.id === id)?.avatar ?? id;
  const awards = [
    {
      label: "Bậc thầy đẩy",
      row: [...ranks].sort((a, b) => b.pushes - a.pushes)[0],
      key: "pushes",
    },
    {
      label: "Thoát hiểm sát nút",
      row: [...ranks].sort((a, b) => b.close - a.close)[0],
      key: "close",
    },
    {
      label: "Tay lướt cừ khôi",
      row: [...ranks].sort((a, b) => b.dashes - a.dashes)[0],
      key: "dashes",
    },
    { label: "Rơi đầu tiên", row: ranks.at(-1) },
  ] as const;
  return (
    <div className="symbol-results">
      <div className="symbol-podium">
        <small>{winners.length > 1 ? "ĐỒNG HẠNG" : "TRỤ LẠI CUỐI CÙNG"}</small>
        <div>
          {winners.map((p) => (
            <span key={p.id}>
              <Avatar id={avatar(p.id)} />
              <strong>{name(p.id)}</strong>
            </span>
          ))}
        </div>
      </div>
      {ranks.map((p) => (
        <div className="standing" key={p.id}>
          <Avatar id={avatar(p.id)} />
          <b>
            #{p.place} {name(p.id)}
          </b>
          <span>
            {p.rounds} lượt · {p.time.toFixed(1)} s · {p.pushes} loại bằng đẩy ·{" "}
            {p.dashes} lượt lướt
          </span>
        </div>
      ))}
      <ul className="symbol-awards">
        {awards.map(
          (award) =>
            award.row &&
            ("key" in award ? !!award.row[award.key] : award.row.place > 1) && (
              <li key={award.label}>
                {award.label} · {name(award.row.id)}
              </li>
            ),
        )}
      </ul>
    </div>
  );
}
