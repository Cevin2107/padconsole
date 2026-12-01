import { useControllerInput } from "../../packages/shared/controller-input";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { socket, nextInputSequence } from "../../packages/shared/client";
import { Avatar } from "../../packages/shared/chrome";
import {
  neutral,
  type Input,
  type RoomView,
  type World,
} from "../../packages/shared/model";
import { footballRules, modes, stadium, teamColors, teamNames } from "./config";
import type { FootballHud, Team } from "./index";
import { paintStadium } from "./art";
import "./style.css";
const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
const name = (room: RoomView, id: number) =>
  room.seats.find((p) => p.id === id)?.name;
export function StadiumPreview({ id }: { id: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current;
    const ctx = node?.getContext("2d");
    if (!ctx || !node) return;
    ctx.setTransform(node.width / 1920, 0, 0, node.height / 1080, 0, 0);
    paintStadium(ctx, id, 775, 382);
  }, [id]);
  if (id === "random")
    return (
      <div className="football-preview football-random" aria-hidden="true">
        ?
      </div>
    );
  return (
    <canvas
      ref={canvas}
      width={420}
      height={180}
      className="football-preview"
      aria-hidden="true"
    />
  );
}
export function FootballSetupScreen({
  room,
  command,
}: {
  room: RoomView;
  command: (s: string, v?: unknown) => void;
}) {
  const setup = room.football!;
  const teams = ([0, 1] as const).map((team) =>
    room.seats.filter((p) => setup.teams[p.id] === team),
  );
  const balanced = Math.abs(teams[0].length - teams[1].length) <= 1;
  const ready = room.seats.every((p) => p.online && p.ready);
  return (
    <section className="football-setup">
      <h1>
        {room.phase === "FOOTBALL_TEAMS"
          ? "Chia đội"
          : room.phase === "FOOTBALL_MODE"
            ? "Chọn chế độ"
            : "Đội hình ra sân"}
      </h1>
      {room.phase === "FOOTBALL_MODE" ? (
        <>
          <div className="football-mode-venue">
            <StadiumPreview id={setup.stadium!} />
            <strong>{stadium(setup.stadium).title}</strong>
          </div>
          <div className="football-mode-grid">
            {Object.entries(modes).map(([id, label]) => (
              <button
                aria-pressed={id === setup.mode}
                onClick={() => command("footballMode", id)}
                key={id}
              >
                {label}
              </button>
            ))}
          </div>
          <label>
            <input
              type="checkbox"
              checked={setup.replay}
              onChange={(e) => command("footballReplay", e.target.checked)}
            />{" "}
            Phát lại bàn thắng
          </label>
          <button className="primary" onClick={() => command("footballPlay")}>
            Ra sân
          </button>
        </>
      ) : (
        <>
          <div className="football-team-grid">
            {teams.map((seats, team) => (
              <article
                key={team}
                style={{ "--team-color": teamColors[team] } as CSSProperties}
              >
                <h2>
                  {teamNames[team]} · {seats.length}
                </h2>
                <div>
                  {seats.map((p) => (
                    <span key={p.id}>
                      <Avatar id={p.avatar ?? p.id} />
                      <b>{p.name}</b>
                      {room.phase === "FOOTBALL_TEAMS" && (
                        <button
                          className="compact"
                          onClick={() => command("footballAssign", p.id)}
                          aria-label={"Đổi đội " + p.name}
                        >
                          Đổi đội
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </article>
            ))}
          </div>
          {room.phase === "FOOTBALL_TEAMS" && (
            <div className="football-controls">
              <button onClick={() => command("footballShuffle")}>
                Xáo trộn đội
              </button>
              <button
                className="primary"
                disabled={!balanced || !ready}
                onClick={() => command("footballVote")}
              >
                Bình chọn sân
              </button>
              {!balanced && <p>Hai đội chỉ được chênh tối đa một người.</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}
export function FootballTeamPad({ room, id }: { room: RoomView; id: number }) {
  const ready = room.seats.find((p) => p.id === id)?.ready;
  return (
    <section className="football-setup">
      <h1>Chọn đội</h1>
      <p>
        {name(room, id)} · {teamNames[room.football?.teams[id] ?? 0]}
      </p>
      <div className="football-controls">
        {([0, 1] as const).map((team) => (
          <button
            key={team}
            aria-pressed={room.football?.teams[id] === team}
            onClick={() => socket.emit("footballTeam", team)}
            style={{ background: teamColors[team], color: "#132137" }}
          >
            {teamNames[team]}
          </button>
        ))}
        <button
          className="primary"
          disabled={ready}
          onClick={() => socket.emit("ready", true)}
        >
          {ready ? "Đã sẵn sàng" : "Xác nhận sẵn sàng"}
        </button>
      </div>
    </section>
  );
}
export function FootballParty({
  room,
  world,
  pause,
}: {
  room: RoomView;
  world?: World;
  pause: () => void;
}) {
  const f = world?.football,
    elapsed = f?.elapsed ?? 0;
  const left = Math.max(0, Math.ceil((f?.overtime ? 240 : 180) - elapsed));
  const replay = !!(
    f?.replay &&
    world &&
    world.t >= f.replayAt &&
    f.celebration
  );
  const event = f?.event;
  const celebration = !!f?.celebration;
  return (
    <div className="football-tv">
      <header>
        <span>{stadium(f?.setup.stadium ?? room.football?.stadium).title}</span>
        <div className="football-score" data-urgent={left <= 30}>
          <b style={{ background: teamColors[0] }}>{f?.score[0] ?? 0}</b>
          <div>
            <strong>{clock(left)}</strong>
            <small>
              {f?.overtime
                ? "GOLDEN GOAL"
                : modes[room.football?.mode ?? "classic"]}
            </small>
          </div>
          <b style={{ background: teamColors[1] }}>{f?.score[1] ?? 0}</b>
        </div>
        <button className="compact secondary" onClick={pause}>
          Tạm dừng
        </button>
      </header>
      {replay ? (
        <p className="football-callout">
          REPLAY · {name(room, event?.id ?? -1) ?? ""}
        </p>
      ) : event && world && (celebration || world.t - event.at < 1.6) ? (
        <p className="football-callout" data-goal={celebration}>
          {celebration && event.id >= 0 && (
            <Avatar
              id={room.seats.find((p) => p.id === event.id)?.avatar ?? event.id}
            />
          )}
          {event.label}
          {event.id >= 0 && " · " + name(room, event.id)}
        </p>
      ) : left === 30 ? (
        <p className="football-callout">FINAL 30 SECONDS</p>
      ) : null}
    </div>
  );
}
type Button = "shoot" | "pass" | "sprint";
export function FootballPad({ hud }: { hud?: FootballHud }) {
  const stick = useRef<{ id: number; x: number; y: number } | undefined>(
      undefined,
    ),
    offsets = useRef({ x: 0, y: 0 });
  const active = useRef(new Map<number, Button>());
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [pressed, setPressed] = useState<Button[]>([]);
  const send = (value?: Input, cancelShot = false) => {
    const buttons = [...active.current.values()];
    if (socket.connected)
      socket.volatile.emit("input", {
        ...(value ?? {
          ...offsets.current,
          shoot: buttons.includes("shoot"),
          sprint: buttons.includes("sprint"),
          action: buttons.includes("pass"),
        }),
        seq: nextInputSequence(),
        cancelShot: value?.cancelShot || cancelShot,
      });
  };
  useControllerInput(
    () => send(),
    () => {
      stick.current = undefined;
      offsets.current = { x: 0, y: 0 };
      active.current.clear();
      setPosition({ x: 0, y: 0 });
      setPressed([]);
      send(neutral(), true);
    },
  );
  const release = (e: PointerEvent) => {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = undefined;
    offsets.current = { x: 0, y: 0 };
    setPosition(offsets.current);
    send();
  };
  function input(e: PointerEvent<HTMLButtonElement>, button: Button) {
    if (e.type === "pointerdown") {
      e.currentTarget.setPointerCapture(e.pointerId);
      active.current.set(e.pointerId, button);
    } else if (!active.current.delete(e.pointerId)) return;
    setPressed([...active.current.values()]);
    send(
      undefined,
      button === "shoot" && e.type !== "pointerup" && e.type !== "pointerdown",
    );
    if (e.type === "pointerup" && button === "shoot") navigator.vibrate?.(16);
  }
  const button = (key: Button, label: string, detail: string) => (
    <button
      className={"football-" + key}
      aria-pressed={pressed.includes(key)}
      onPointerDown={(e) => input(e, key)}
      onPointerUp={(e) => input(e, key)}
      onPointerCancel={(e) => input(e, key)}
      onLostPointerCapture={(e) => input(e, key)}
    >
      {label}
      <small>{detail}</small>
    </button>
  );
  return (
    <section
      className="football-pad"
      style={{ "--team-color": teamColors[hud?.team ?? 0] } as CSSProperties}
    >
      <div className="football-pad-score">
        <b>{teamNames[hud?.team ?? 0]}</b>
        <strong>
          {hud?.score[0] ?? 0} – {hud?.score[1] ?? 0}
        </strong>
        <span>{clock(hud?.remaining ?? 180)}</span>
        <label>
          Thể lực <meter min={0} max={1} value={hud?.stamina ?? 1} />
        </label>
      </div>
      <div className="football-pad-grid">
        <div
          className="football-stick"
          aria-label="Joystick"
          onPointerDown={(e) => {
            if (stick.current) return;
            stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const p = stick.current;
            if (!p || p.id !== e.pointerId) return;
            const x = e.clientX - p.x,
              y = e.clientY - p.y,
              d = Math.max(43, Math.hypot(x, y));
            offsets.current = { x: x / d, y: y / d };
            setPosition(offsets.current);
            send();
          }}
          onPointerUp={release}
          onPointerCancel={release}
          onLostPointerCapture={release}
        >
          <div>
            <i
              style={{
                transform: `translate(${position.x * 30}px,${position.y * 30}px)`,
              }}
            />
          </div>
        </div>
        <div className="football-actions">
          {button(
            "shoot",
            hud?.holding ? "SHOOT" : "TACKLE",
            hud?.holding
              ? "Giữ để tích lực"
              : hud?.cool && hud.cool > 0.05
                ? hud.cool.toFixed(1) + " s"
                : "Tranh bóng",
          )}
          {button(
            "pass",
            hud?.holding ? "PASS" : "CALL BALL",
            hud?.holding ? "Chuyền" : "Gọi bóng",
          )}
          {button("sprint", "SPRINT", "Giữ để chạy nhanh")}
        </div>
      </div>
      <div className="football-pad-foot">
        <b>
          {hud?.holding
            ? "GOT THE BALL!"
            : (hud?.label ?? "Di chuyển để đón bóng")}
        </b>
        <label>
          Lực sút{" "}
          <meter
            min={0}
            max={footballRules.charge}
            low={0.64}
            high={0.75}
            optimum={0.7}
            value={hud?.charge ?? 0}
          />
        </label>
      </div>
    </section>
  );
}
export function FootballResults({
  room,
  command,
}: {
  room: RoomView;
  command: (s: string) => void;
}) {
  const result = room.footballResult!;
  const winner =
    result.score[0] === result.score[1]
      ? -1
      : result.score[0] > result.score[1]
        ? 0
        : 1;
  const players = room.seats.filter((p) => result.players[p.id]);
  const leader = (metric: (p: (typeof result.players)[number]) => number) => {
    const order = [...players].sort(
      (a, b) => metric(result.players[b.id]) - metric(result.players[a.id]),
    );
    return order.length && metric(result.players[order[0].id]) > 0
      ? order[0].name
      : "—";
  };
  const awards: [string, (p: (typeof result.players)[number]) => number][] = [
    ["MVP", (p) => p.goals * 5 + p.assists * 4 + p.steals * 2 + p.passes],
    ["Golden Boot", (p) => p.goals],
    ["Playmaker", (p) => p.assists],
    ["Wall Defender", (p) => p.steals],
    ["Speedster", (p) => p.distance],
    ["Sharpshooter", (p) => (p.shots ? p.onTarget / p.shots : 0)],
  ];
  return (
    <section className="football-result">
      <h2>
        {winner < 0
          ? "Hòa chung cuộc"
          : teamNames[winner as Team] + " chiến thắng"}
      </h2>
      <div className="football-final-score">
        {result.score[0]} – {result.score[1]}
      </div>
      <div className="football-champs">
        {players
          .filter((p) => winner < 0 || result.players[p.id].team === winner)
          .map((p) => (
            <span key={p.id}>
              <Avatar id={p.avatar ?? p.id} />
              <b>{p.name}</b>
            </span>
          ))}
      </div>
      <dl>
        {awards.map(([title, metric]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{leader(metric)}</dd>
          </div>
        ))}
      </dl>
      {room.phase === "FINAL_RESULT" && room.queue.length === 1 && (
        <div className="football-controls">
          <button className="primary" onClick={() => command("footballPlay")}>
            Đá lại
          </button>
          <button onClick={() => command("footballShuffle")}>
            Xáo trộn đội
          </button>
          <button onClick={() => command("footballVote")}>Đổi sân</button>
          <button onClick={() => command("lobby")}>Về phòng chờ</button>
        </div>
      )}
    </section>
  );
}
