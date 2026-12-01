import { useControllerInput } from "../../packages/shared/controller-input";
import React, {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { Avatar } from "../../packages/shared/chrome";
import { nextInputSequence, socket } from "../../packages/shared/client";
import {
  colors,
  neutral,
  type Input,
  type RoomView,
  type Seat,
  type World,
} from "../../packages/shared/model";
import { effect, music, unlock } from "../../packages/shared/audio";
import { difficulties, maps, rules, upgrades, waves, weapons } from "./config";
import type { ZombieHud } from "./index";
import { arena, mapArt } from "./render";
import "./style.css";

type Command = (name: string, value?: unknown) => void;
const pad = (n: number) => String(n).padStart(2, "0");
const clock = (n: number) => pad(Math.floor(n / 60)) + ":" + pad(n % 60);
const select = (stage: string, choice: number) =>
  socket.emit("zombieChoice", { stage, choice });
const tint = (color: string) => ({ "--zi-accent": color }) as CSSProperties;
const art = (id: number) =>
  ({
    "--zi-art": "url(" + mapArt(id) + ")",
    ...tint(maps[id].color),
  }) as CSSProperties;
type IconName =
  | "paw"
  | "cross"
  | "target"
  | "bolt"
  | "shield"
  | "gun"
  | "moon"
  | "star"
  | "dash"
  | "sight"
  | "arrow"
  | "skull";
const paths: Record<IconName, string> = {
  paw: "M12 11c-3 0-7 4-7 6a3 3 0 0 0 3 3c1 0 2-1 4-1s3 1 4 1a3 3 0 0 0 3-3c0-2-4-6-7-6ZM6 10a2 3 0 1 1 0-6 2 3 0 0 1 0 6ZM11 8a2 3 0 1 1 0-6 2 3 0 0 1 0 6ZM17 9a2 3 0 1 1 0-6 2 3 0 0 1 0 6ZM21 13a2 3 0 1 1 0-6 2 3 0 0 1 0 6Z",
  cross: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z",
  target:
    "M12 2v5m0 10v5M2 12h5m10 0h5M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z M13 12a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z",
  bolt: "m13 2-9 12h7l-1 8 10-12h-7Z",
  shield: "M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6Z M8 12l3 3 5-6",
  gun: "M3 7h19v6H12l-4 7H3l2-7H3Z M16 7V4 M17 10h3",
  moon: "M20 16A9 9 0 0 1 8 4a9 9 0 1 0 12 12Z M16 2v6m-3-3h6",
  star: "m12 2 3 7 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
  dash: "M3 8h11M2 12h18M3 16h11m2-10 6 6-6 6",
  sight: "M12 3 3 12l9 9 9-9Z M12 8v8m-4-4h8",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  skull: "M5 15a8 8 0 1 1 14 0l-3 2v4H8v-4Zm4-4h.1m5.9 0h.1m-4.1 6v4m2-4v4",
};
function Icon({ name }: { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}
const weaponIcons: IconName[] = [
  "gun",
  "target",
  "dash",
  "sight",
  "bolt",
  "moon",
  "arrow",
  "cross",
];
const upgradeIcons: IconName[] = [
  "cross",
  "bolt",
  "paw",
  "dash",
  "shield",
  "cross",
  "moon",
  "gun",
  "arrow",
  "star",
  "dash",
  "paw",
  "target",
  "shield",
];
const showAdvance = (value?: number) => socket.emit("zombieAdvance", value);
function Brand() {
  return (
    <div className="zi-brand">
      <span>
        <Icon name="paw" />
      </span>
      <div>
        <b>Zombie Invasion</b>
        <small>Party Arena</small>
      </div>
    </div>
  );
}
function Top({ children }: { children: React.ReactNode }) {
  return (
    <header className="zi-top">
      <Brand />
      {children}
    </header>
  );
}
function Health({ hp, max }: { hp: number; max: number }) {
  return (
    <span
      className="zi-health"
      data-low={hp / max < 0.3}
      role="meter"
      aria-label="Máu"
      aria-valuemin={0}
      aria-valuenow={Math.ceil(hp)}
      aria-valuemax={max}
    >
      <i style={{ width: (100 * hp) / max + "%" }} />
    </span>
  );
}
function SeatCard({
  member,
  hp,
  max,
  weapon,
  status,
}: {
  member: Seat;
  hp: number;
  max: number;
  weapon: number;
  status: string;
}) {
  return (
    <div
      className="zi-seat"
      style={tint(colors[member.id % colors.length])}
      data-status={status}
    >
      <Avatar id={member.avatar ?? member.id} />
      <div>
        <b title={member.name}>{member.name}</b>
        <Health hp={hp} max={max} />
        <small>{status || Math.ceil(hp) + "/" + max}</small>
      </div>
      <Icon name={weaponIcons[weapon]} />
    </div>
  );
}
export function ZombieParty({
  room,
  command,
}: {
  room: RoomView;
  command: Command;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [world, setWorld] = useState<World>();
  const [audio, setAudio] = useState(false);
  const audioEnabled = useRef(false);
  useEffect(() => {
    const draw = arena(canvas.current!);
    let lastUI = -1,
      lastSound = -999,
      lastStage = "",
      lastKills = 0,
      lastWave = 0;
    function update(w: World) {
      const z = w.zombie;
      if (!z) return;
      draw.snapshot(w);
      if (w.t < lastUI || w.t - lastUI >= 0.09 || z.stage !== lastStage) {
        setWorld(w);
        lastUI = w.t;
      }
      if (lastStage !== z.stage || lastWave !== z.wave) {
        if (
          audioEnabled.current &&
          ["countdown", "boss", "battle", "upgrade"].includes(z.stage)
        )
          effect(z.stage === "boss" ? 190 : z.stage === "upgrade" ? 780 : 480);
        lastStage = z.stage;
        lastWave = z.wave;
      }
      if (
        (z.kills > lastKills || z.bolts.some((b) => b.until > w.t)) &&
        w.t - lastSound > 0.16
      ) {
        const gun = z.bolts[0]?.color;
        if (audioEnabled.current)
          effect(
            gun === "#a4dbff"
              ? 330
              : gun === "#ff8059"
                ? 190
                : gun === "#75edbf"
                  ? 680
                  : z.kills > lastKills
                    ? 570
                    : 270,
          );
        lastSound = w.t;
      }
      lastKills = z.kills;
    }
    socket.on("world", update);
    return () => {
      socket.off("world", update);
      draw.destroy();
    };
  }, [room.leg, room.round]);
  const z = world?.zombie,
    t = world?.t ?? 0,
    stage = z?.stage ?? "map";
  const map = z?.map ?? 2,
    remaining = Math.max(0, Math.ceil((z?.until ?? 20) - t));
  const showBattle = ["countdown", "battle", "boss", "result"].includes(stage);
  const boss = z?.enemies.find((e) => e.kind === 8);
  const roster = world?.players ?? room.seats;
  useEffect(() => {
    if (audio && !room.paused && room.phase === "PLAYING")
      return music(stage === "boss" || (z?.wave ?? 1) >= 6);
  }, [audio, room.paused, room.phase, stage, z?.wave]);
  return (
    <main className="zi-party" data-stage={stage} style={art(map)}>
      <canvas
        ref={canvas}
        width={1600}
        height={900}
        className="zi-canvas"
        aria-label={"Đấu trường " + maps[map].name}
      />
      <div className="zi-vignette" />
      <Top>
        <div className="zi-tools">
          <span>
            PHÒNG <b>{room.code}</b>
          </span>
          <button
            aria-label={audio ? "Tắt âm" : "Bật âm"}
            title={audio ? "Tắt âm" : "Bật âm"}
            onClick={() => {
              unlock();
              audioEnabled.current = !audio;
              setAudio(!audio);
            }}
          >
            {audio ? "Âm thanh bật" : "Bật âm"}
          </button>
          <button
            aria-label="Tạm dừng"
            disabled={room.phase !== "PLAYING"}
            onClick={() => command("pause")}
          >
            Ⅱ
          </button>
        </div>
      </Top>
      {!showBattle && (
        <section className="zi-menu" key={stage}>
          <div className="zi-menu-heading">
            <div className="zi-kicker">
              <Icon name={stage === "upgrade" ? "star" : "moon"} />
              {stage === "upgrade"
                ? "WAVE CLEARED"
                : "CUTE ANIMALS. DEADLY NIGHTS."}
            </div>
            <h1>
              {stage === "map"
                ? "Chọn chiến trường"
                : stage === "difficulty"
                  ? "Chọn độ khó"
                  : stage === "weapons"
                    ? "Trang bị vũ khí"
                    : stage === "lineup"
                      ? "Đội hình sống sót"
                      : "Chọn nâng cấp"}
            </h1>
            <p>
              {stage === "map"
                ? "Bình chọn bản đồ trên tay cầm"
                : stage === "difficulty"
                  ? maps[map].name + " · Host chọn độ khó"
                  : stage === "weapons"
                    ? "Chọn vũ khí khởi đầu trên tay cầm"
                    : stage === "lineup"
                      ? maps[map].name +
                        " · " +
                        difficulties[z?.difficulty ?? 1]
                      : "Mỗi người chọn một thẻ trên tay cầm"}
            </p>
          </div>
          {stage === "map" && (
            <div className="zi-maps">
              {maps.map((m, i) => {
                const voters = roster.filter((p) => z?.votes[p.id] === i);
                return (
                  <article
                    key={m.name}
                    className="zi-map"
                    style={art(i)}
                    data-votes={voters.length > 0}
                  >
                    <span className="zi-votes">{voters.length} phiếu</span>
                    <div className="zi-map-info">
                      <strong>{m.name}</strong>
                      <small>{m.terrain}</small>
                    </div>
                    {voters.length > 0 && (
                      <div className="zi-voters">
                        {voters.map((p) => (
                          <Avatar key={p.id} id={p.avatar ?? p.id} />
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
          {stage === "difficulty" && (
            <div className="zi-options">
              {difficulties.map((d, i) => (
                <button
                  key={d}
                  style={tint(["#9adbac", "#dcc0ff", "#ff909e"][i])}
                  onClick={() => showAdvance(i)}
                >
                  <Icon
                    name={i === 0 ? "shield" : i === 1 ? "target" : "skull"}
                  />
                  <b>{d}</b>
                  <small>
                    {
                      [
                        "Zombie yếu hơn",
                        "Nhịp độ cân bằng",
                        "Zombie khỏe và đánh đau hơn",
                      ][i]
                    }
                  </small>
                </button>
              ))}
            </div>
          )}
          {stage === "weapons" && (
            <div className="zi-weapons">
              {weapons.map((gun, i) => (
                <article key={gun.name} style={tint(gun.color)}>
                  <Icon name={weaponIcons[i]} />
                  <div>
                    <b>{gun.name}</b>
                    <small>{gun.skill}</small>
                  </div>
                </article>
              ))}
            </div>
          )}
          {(stage === "lineup" ||
            stage === "upgrade" ||
            stage === "weapons") && (
            <div
              className={
                "zi-lineup" + (stage === "lineup" ? " zi-lineup-large" : "")
              }
            >
              {roster.map((p) => {
                const s = z?.party[p.id];
                return (
                  <div key={p.id} style={tint(colors[p.id % colors.length])}>
                    <Avatar id={p.avatar ?? p.id} />
                    <b>{p.name}</b>
                    <small>
                      {stage === "upgrade"
                        ? s?.selected === undefined
                          ? "Đang chọn"
                          : upgrades[s.selected][0]
                        : weapons[s?.weapon ?? 0].name}
                    </small>
                  </div>
                );
              })}
            </div>
          )}
          {stage !== "lineup" && (
            <footer className="zi-menu-footer">
              <span className="zi-count-small">
                {pad(remaining)}
                <small>GIÂY</small>
              </span>
              {["map", "weapons", "difficulty"].includes(stage) && (
                <button className="zi-primary" onClick={() => showAdvance()}>
                  Tiếp tục <Icon name="arrow" />
                </button>
              )}
            </footer>
          )}
        </section>
      )}
      {showBattle && (
        <>
          <section className="zi-battle-hud">
            <div className="zi-location">
              <span className="zi-kicker">
                <Icon name="moon" />
                {difficulties[z?.difficulty ?? 1]}
              </span>
              <b>{maps[map].name}</b>
            </div>
            <div className="zi-wave">
              <span>
                WAVE {pad(z?.wave ?? 1)}
                <i> / 10</i>
              </span>
              <strong>{clock(remaining)}</strong>
              <div>
                <i
                  style={{
                    width:
                      100 * Math.min(1, remaining / waves[(z?.wave ?? 1) - 1]) +
                      "%",
                  }}
                />
              </div>
            </div>
            <div className="zi-stats">
              <span>
                <Icon name="paw" />
                <b>
                  {world?.players.filter((p) => p.alive).length ??
                    roster.length}
                  /{roster.length}
                </b>{" "}
                còn sống
              </span>
              <span>
                <Icon name="skull" />
                <b>{z?.kills ?? 0}</b> zombie
              </span>
            </div>
          </section>
          <div className="zi-team" data-crowded={roster.length > 8}>
            {roster.map((p) => {
              const s = z?.party[p.id];
              return (
                <SeatCard
                  key={p.id}
                  member={p}
                  hp={s?.hp ?? 100}
                  max={s?.max ?? 100}
                  weapon={s?.weapon ?? 0}
                  status={
                    s?.down
                      ? s.down > t
                        ? "SOS · " + Math.ceil(s.down - t)
                        : "Đã bị loại"
                      : ""
                  }
                />
              );
            })}
          </div>
          {boss && stage === "battle" && (
            <div className="zi-boss">
              <b>King Zombo</b>
              <Health hp={Math.max(0, boss.hp)} max={boss.max} />
            </div>
          )}
          {z?.note && z.note.until > t && stage === "battle" && (
            <div className="zi-callout">{z.note.text}</div>
          )}
          {(stage === "countdown" ||
            stage === "boss" ||
            stage === "result") && (
            <div className="zi-burst" key={stage} data-outcome={z?.outcome}>
              <span>
                {stage === "countdown"
                  ? "SẴN SÀNG"
                  : stage === "boss"
                    ? "FINAL BOSS"
                    : maps[map].name}
              </span>
              <strong>
                {stage === "countdown"
                  ? remaining || "SURVIVE!"
                  : stage === "boss"
                    ? "KING ZOMBO"
                    : z?.outcome === "victory"
                      ? "TEAM SURVIVED!"
                      : "THE HORDE WON"}
              </strong>
            </div>
          )}
        </>
      )}
      {room.paused && (
        <div className="zi-pause">
          <section>
            <h2>Tạm dừng</h2>
            <button className="zi-primary" onClick={() => command("resume")}>
              Tiếp tục
            </button>
            <button onClick={() => command("restart")}>Chơi lại</button>
            <button onClick={() => command("lobby")}>Về sảnh</button>
          </section>
        </div>
      )}
    </main>
  );
}
export function ZombieResults({
  room,
  command,
}: {
  room: RoomView;
  command: Command;
}) {
  const result = room.zombieResult!,
    won = result.outcome === "victory";
  return (
    <main
      className="zi-party zi-results"
      style={art(result.map)}
      data-outcome={result.outcome}
    >
      <div className="zi-vignette" />
      <Top>
        <span className="zi-room">
          PHÒNG <b>{room.code}</b>
        </span>
      </Top>
      <section className="zi-menu">
        <div className="zi-menu-heading">
          <div className="zi-kicker">
            <Icon name={won ? "star" : "skull"} />
            {maps[result.map].name}
          </div>
          <h1>{won ? "TEAM SURVIVED!" : "THE HORDE WON"}</h1>
          <p>
            {won
              ? "Đội của bạn đã đánh bại King Zombo"
              : "Đội đã trụ đến Wave " + pad(result.wave)}{" "}
            · {result.kills} zombie bị hạ
          </p>
        </div>
        <div className="zi-lineup zi-lineup-large">
          {room.seats.map((p) => (
            <div key={p.id} style={tint(colors[p.id % colors.length])}>
              <Avatar id={p.avatar ?? p.id} />
              <b>{p.name}</b>
            </div>
          ))}
        </div>
        <div className="zi-awards">
          {result.awards.map((a, i) => {
            const p = room.seats.find((s) => s.id === a.id);
            return (
              <article key={a.title}>
                <Icon name={upgradeIcons[i]} />
                <div>
                  <b>{a.title}</b>
                  <small>
                    {p?.name ?? "—"} · {a.value}
                  </small>
                </div>
              </article>
            );
          })}
        </div>
        <footer className="zi-menu-footer">
          {room.phase === "FINAL_RESULT" ? (
            <>
              <button
                className="zi-primary"
                onClick={() =>
                  room.queue.length === 1
                    ? socket.emit("zombieReplay", false)
                    : command("rematch")
                }
              >
                Tái đấu
              </button>
              {room.queue.length === 1 && (
                <button onClick={() => socket.emit("zombieReplay", true)}>
                  Đổi bản đồ
                </button>
              )}
              <button onClick={() => command("lobby")}>Về sảnh</button>
            </>
          ) : (
            <button className="zi-primary" onClick={() => command("next")}>
              Tiếp theo
            </button>
          )}
        </footer>
      </section>
    </main>
  );
}
function TouchPad({
  nearby,
  skill,
  cool,
  skillTime,
}: {
  nearby: boolean;
  skill: string;
  cool: number;
  skillTime: number;
}) {
  const input = useRef<Input>(neutral()),
    stick = useRef<{ id: number; x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState<
    Partial<Record<"action" | "gas" | "brake", boolean>>
  >({});
  const last = useRef(-100);
  function send(force = false) {
    const now = performance.now();
    if (socket.connected && (force || now - last.current >= 36)) {
      last.current = now;
      socket.volatile.emit("input", {
        ...input.current,
        seq: nextInputSequence(),
      });
    }
  }
  useControllerInput(
    () => send(),
    () => {
      stick.current = null;
      input.current = neutral();
      setKnob({ x: 0, y: 0 });
      setHeld({});
      send(true);
    },
    55,
  );
  useEffect(() => {
    if (!nearby) {
      input.current.brake = false;
      setHeld((prev) => ({ ...prev, brake: false }));
      send();
    }
  }, [nearby]);
  function point(e: PointerEvent<HTMLDivElement>) {
    const s = stick.current;
    if (s?.id !== e.pointerId) return;
    const dx = e.clientX - s.x,
      dy = e.clientY - s.y,
      length = Math.max(42, Math.hypot(dx, dy));
    input.current.x = dx / length;
    input.current.y = dy / length;
    setKnob({ x: input.current.x * 35, y: input.current.y * 35 });
    send();
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (stick.current?.id !== e.pointerId) return;
    stick.current = null;
    input.current.x = input.current.y = 0;
    setKnob({ x: 0, y: 0 });
    send(true);
  }
  function bind(key: "action" | "gas" | "brake") {
    function set(value: boolean) {
      input.current[key] = value;
      setHeld((prev) => ({ ...prev, [key]: value }));
      send(true);
    }
    return {
      onPointerDown: (e: PointerEvent<HTMLButtonElement>) => {
        if (input.current[key]) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        set(true);
        navigator.vibrate?.(16);
      },
      onPointerUp: () => set(false),
      onPointerCancel: () => set(false),
      onLostPointerCapture: () => {
        if (input.current[key]) set(false);
      },
      onKeyDown: (e: React.KeyboardEvent) => {
        if ([" ", "Enter"].includes(e.key) && !e.repeat) {
          e.preventDefault();
          set(true);
        }
      },
      onKeyUp: (e: React.KeyboardEvent) => {
        if ([" ", "Enter"].includes(e.key)) {
          e.preventDefault();
          set(false);
        }
      },
    };
  }
  return (
    <div className="zi-touch">
      <div
        className="zi-stick-area"
        role="group"
        aria-label="Joystick"
        onPointerDown={(e) => {
          if (stick.current) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          stick.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
        }}
        onPointerMove={point}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <div className="zi-stick">
          <i
            style={{
              transform: "translate(" + knob.x + "px," + knob.y + "px)",
            }}
          />
          <span>DI CHUYỂN</span>
        </div>
      </div>
      <div className="zi-action-area">
        <button
          className="zi-action zi-revive"
          aria-label="Giữ để cứu"
          disabled={!nearby}
          data-held={held.brake}
          {...bind("brake")}
        >
          <Icon name="cross" />
          <b>REVIVE</b>
          <small>Giữ để cứu</small>
        </button>
        <button
          className="zi-action zi-dash"
          data-held={held.action}
          style={
            {
              "--zi-charge":
                Math.max(0, 100 - (cool / rules.dashCooldown) * 100) + "%",
            } as CSSProperties
          }
          {...bind("action")}
        >
          <Icon name="dash" />
          <b>DASH</b>
          <small>{cool > 0 ? cool.toFixed(1) + " s" : "Sẵn sàng"}</small>
        </button>
        <button
          className="zi-action zi-skill"
          data-held={held.gas}
          style={
            {
              "--zi-charge":
                Math.max(0, 100 - (skillTime / rules.skillCooldown) * 100) +
                "%",
            } as CSSProperties
          }
          {...bind("gas")}
        >
          <Icon name="bolt" />
          <b>SKILL</b>
          <small>{skillTime > 0 ? Math.ceil(skillTime) + " s" : skill}</small>
        </button>
      </div>
    </div>
  );
}
export function ZombiePhone({
  room,
  me,
  hud,
  time,
  cool,
  online,
}: {
  room: RoomView;
  me: Seat;
  hud?: ZombieHud;
  time: number;
  cool: number;
  online: boolean;
}) {
  const stage = hud?.stage ?? "map",
    s = hud?.state,
    map = hud?.map ?? 2;
  const hp = s?.hp ?? 100,
    max = s?.max ?? 100,
    down = Math.max(0, Math.ceil((s?.down ?? 0) - time));
  const weapon = weapons[s?.weapon ?? 0],
    remaining = hud?.remaining ?? 20;
  const result = room.phase.endsWith("RESULT")
    ? room.zombieResult?.outcome
    : undefined;
  const liveBattle =
    room.phase === "PLAYING" &&
    !room.paused &&
    online &&
    stage === "battle" &&
    hp > 0;
  useEffect(() => {
    if (down === 20) navigator.vibrate?.([30, 40, 25]);
  }, [down]);
  return (
    <main
      className="zi-phone"
      data-low={hp / max < 0.3}
      data-stage={stage}
      style={art(map)}
    >
      <header className="zi-phone-top">
        <div className="zi-phone-player">
          <Avatar id={me.avatar ?? me.id} />
          <div>
            <b>{me.name}</b>
            <Health hp={hp} max={max} />
            <small>
              {Math.ceil(hp)}/{max} HP · {weapon.name}
            </small>
          </div>
        </div>
        <div className="zi-phone-wave">
          <span>WAVE {pad(hud?.wave ?? 1)} / 10</span>
          <b>{clock(remaining)}</b>
        </div>
        <div className="zi-phone-link">
          <i data-online={online} />
          {room.code}
        </div>
      </header>
      {liveBattle ? (
        <TouchPad
          nearby={!!hud?.nearby}
          skill={weapon.skill}
          cool={cool}
          skillTime={Math.max(0, (s?.skill ?? 0) - time)}
        />
      ) : (
        <section className="zi-phone-menu">
          {result ? (
            <h1>{result === "victory" ? "TEAM SURVIVED!" : "THE HORDE WON"}</h1>
          ) : !online ? (
            <h1>Đang kết nối lại</h1>
          ) : room.paused ? (
            <h1>Đang tạm dừng</h1>
          ) : room.phase === "COUNTDOWN" ? (
            <h1>Chuẩn bị</h1>
          ) : stage === "map" ? (
            <>
              <h1>Chọn chiến trường</h1>
              <div className="zi-phone-maps">
                {maps.map((m, i) => (
                  <button
                    key={m.name}
                    style={art(i)}
                    onClick={() => select(stage, i)}
                    aria-pressed={hud?.vote === i}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </>
          ) : stage === "weapons" ? (
            <>
              <h1>Trang bị vũ khí</h1>
              <div className="zi-phone-options">
                {weapons.map((gun, i) => (
                  <button
                    key={gun.name}
                    style={tint(gun.color)}
                    onClick={() => select(stage, i)}
                    aria-pressed={s?.weapon === i}
                  >
                    <Icon name={weaponIcons[i]} />
                    <span>
                      <b>{gun.name}</b>
                      <small>{gun.skill}</small>
                    </span>
                  </button>
                ))}
              </div>
            </>
          ) : stage === "upgrade" ? (
            <>
              <h1>Chọn nâng cấp</h1>
              <div className="zi-upgrades">
                {s?.cards.map((i) => (
                  <button
                    key={i}
                    disabled={s.selected !== undefined}
                    aria-pressed={s.selected === i}
                    onClick={() => select(stage, i)}
                  >
                    <Icon name={upgradeIcons[i]} />
                    <b>{upgrades[i][0]}</b>
                    <small>{upgrades[i][1]}</small>
                  </button>
                ))}
              </div>
            </>
          ) : stage === "battle" && hp === 0 ? (
            <>
              <div className="zi-phone-sos">
                <Icon name={down ? "cross" : "moon"} />
              </div>
              <h1>{down ? "SOS · " + down + " s" : "Chờ đợt tiếp theo"}</h1>
              <p>
                {down
                  ? s?.revive
                    ? "Đồng đội đang cứu bạn"
                    : "Đồng đội cần đến gần để cứu"
                  : "Bạn sẽ hồi sinh khi đội qua đợt này."}
              </p>
              {!!s?.revive && <Health hp={s.revive} max={rules.revive} />}
            </>
          ) : (
            <>
              <h1>
                {stage === "difficulty"
                  ? "Host đang chọn độ khó"
                  : stage === "lineup"
                    ? "Đội hình sẵn sàng"
                    : stage === "boss"
                      ? "KING ZOMBO"
                      : stage === "countdown"
                        ? remaining
                        : stage === "result"
                          ? "Kết thúc trận"
                          : "Chuẩn bị"}
              </h1>
              <p>{maps[map].name}</p>
            </>
          )}
        </section>
      )}
    </main>
  );
}
