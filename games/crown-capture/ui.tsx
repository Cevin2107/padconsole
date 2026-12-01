import { useEffect, useRef } from "react";
import { Avatar } from "../../packages/shared/chrome";
import { socket } from "../../packages/shared/client";
import { Joystick, useJoystick } from "../../packages/shared/joystick";
import { useControllerInput } from "../../packages/shared/controller-input";
import {
  neutral,
  colors,
  type Input,
  type RoomView,
  type Seat,
  type World,
} from "../../packages/shared/model";
import { captureResults, type CaptureHud } from "./index";
import { crownVenue, crownWalls, crownZones } from "./maps";
import { createCapture3D, fieldPreview } from "./scene";
import "./style.css";

const clock = (s: number) =>
  Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");

export function CapturePreview({
  map,
  live = false,
}: {
  map?: string;
  live?: boolean;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const diagram = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (live && parent.current)
      return createCapture3D(parent.current, fieldPreview(map)).destroy;
    const canvas = diagram.current,
      ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const field = fieldPreview(map),
      venue = crownVenue(map);
    const hex = (n: number) => "#" + n.toString(16).padStart(6, "0");
    ctx.setTransform(0.225, 0, 0, 0.155, canvas.width / 2, canvas.height / 2);
    ctx.fillStyle = hex(venue.land);
    ctx.fillRect(-700, -500, 1400, 1000);
    ctx.fillStyle = hex(venue.floor);
    ctx.fillRect(-field.width, -field.depth, field.width * 2, field.depth * 2);
    ctx.strokeStyle = hex(venue.stone);
    ctx.lineWidth = 25;
    ctx.strokeRect(
      -field.width,
      -field.depth,
      field.width * 2,
      field.depth * 2,
    );
    for (const wall of crownWalls(field, 0)) {
      ctx.fillStyle = hex(venue.stone);
      ctx.fillRect(wall.x - wall.w / 2, wall.y - wall.d / 2, wall.w, wall.d);
    }
    for (const zone of crownZones(field, 0)) {
      ctx.fillStyle = field.map === "lava" ? "#f2623b" : "#784e6599";
      ctx.beginPath();
      ctx.arc(zone.x, zone.y, zone.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#ffe5a0";
    ctx.font = "bold 85px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("♛", 0, 5);
  }, [map, live]);
  return live ? (
    <div ref={parent} className="capture-preview" />
  ) : (
    <canvas
      ref={diagram}
      className="capture-preview"
      width={280}
      height={158}
      aria-label={crownVenue(map).title}
    />
  );
}

export function CaptureParty({
  room,
  world,
}: {
  room: RoomView;
  world?: World;
}) {
  const time = world ? Math.max(0, Math.ceil(world.limit - world.t)) : 120;
  const state = world?.capture,
    owner = world?.players.find((p) => p.id === world.holder);
  const players = world && state ? captureResults(world) : [];
  return (
    <div className="capture-hud">
      <header>
        <b>Crown Capture</b>
        <small>{crownVenue(room.captureMap).title}</small>
      </header>
      <div className="capture-time">
        <strong data-frenzy={time <= 20}>{clock(time)}</strong>
        {time <= 20 && time > 0 && <b>ROYAL FRENZY · ×2</b>}
        {owner && (
          <span>
            ♛ {owner.name} · {Math.floor(state!.crown.streak)}s
          </span>
        )}
        {state?.event?.kind === "streak" && world!.t - state.event.at < 1.5 && (
          <b>ROYAL STREAK!</b>
        )}
      </div>
      <aside>
        <ol aria-label="Bảng xếp hạng">
          {players.map((p) => (
            <li
              key={p.id}
              data-owner={world?.holder === p.id}
              style={{ borderColor: colors[p.id % colors.length] }}
            >
              <span>
                {p.place} · {room.seats.find((s) => s.id === p.id)?.name}
              </span>
              <b>{p.score}</b>
            </li>
          ))}
        </ol>
      </aside>
      {room.phase === "GIFT_INTRO" && (
        <div className="capture-intro">Tìm nhân vật có tên bạn</div>
      )}
    </div>
  );
}

export function CapturePad({ hud, seat }: { hud?: CaptureHud; seat: Seat }) {
  const input = useRef<Input>(neutral());
  const send = () => {
    if (socket.connected) socket.volatile.emit("input", input.current);
  };
  const edge = () => {
    if (socket.connected) socket.emit("input", input.current);
  };
  const joystick = useJoystick((x, y, instant) => {
    Object.assign(input.current, { x, y });
    if (instant) edge();
  });
  useControllerInput(send, () => {
    input.current = neutral();
    joystick.reset();
    edge();
  });
  const previousLoss = useRef(hud?.lost);
  useEffect(() => {
    if (
      hud?.lost &&
      previousLoss.current !== undefined &&
      hud.lost > previousLoss.current
    )
      navigator.vibrate?.(42);
    previousLoss.current = hud?.lost;
  }, [hud?.lost]);
  const cooldown = (value = 0) =>
    value > 0.05 ? value.toFixed(1) + "s" : "Sẵn sàng";
  const buttons = [
    {
      key: "drift",
      label: "PUNCH",
      sub: hud?.punch ? cooldown(hud.punch) : "Giữ để tích lực",
      disabled: false,
    },
    { key: "sprint", label: "DASH", sub: cooldown(hud?.dash), disabled: false },
    {
      key: "giftItem",
      label: "ITEM",
      sub: hud?.item ?? "Trống",
      disabled: !hud?.item,
    },
  ] as const;
  return (
    <section className="capture-pad" data-carrying={!!hud?.carrying}>
      <div className="capture-phone-stats">
        <Avatar id={seat.avatar ?? seat.id} />
        <b>{seat.name}</b>
        <span>
          {hud?.score ?? 0} điểm · Hạng {hud?.place ?? "–"}
        </span>
        <strong>{clock(hud?.time ?? 120)}</strong>
      </div>
      <div className="capture-phone-owner" role="status">
        {hud?.carrying
          ? "♛ YOU HAVE THE CROWN! · " + Math.floor(hud.streak) + "s"
          : hud?.owner
            ? "♛ " + hud.owner
            : "Vương miện đang trên sân"}
      </div>
      <div className="pad-split joystick-split">
        <Joystick {...joystick.props} />
        <div className="capture-actions">
          {buttons.map(({ key, label, sub, disabled }) => {
            const release = () => {
              if (input.current[key]) {
                input.current[key] = false;
                edge();
              }
            };
            return (
              <button
                type="button"
                key={key}
                aria-disabled={disabled}
                onPointerDown={(e) => {
                  if (disabled || input.current[key]) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  input.current[key] = true;
                  edge();
                }}
                onPointerUp={release}
                onPointerCancel={release}
                onLostPointerCapture={release}
              >
                <b>{label}</b>
                <small>{sub}</small>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function CaptureResults({ room }: { room: RoomView }) {
  const result = room.captureResult ?? [];
  const ceremony = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ceremony.current || !room.captureResult?.length) return;
    const seats = room.captureResult.flatMap((p) => {
      const player = room.seats.find((s) => s.id === p.id);
      return player ? [{ ...player, place: p.place }] : [];
    });
    return createCapture3D(ceremony.current, undefined, seats).destroy;
  }, [room.captureResult]);
  const podium = result.filter((p) => p.place <= 3).slice(0, 3);
  const seat = (id: number) => room.seats.find((s) => s.id === id);
  const name = (id: number) => seat(id)?.name ?? "Người chơi";
  const titles = [
    ["Crown King", "score"],
    ["Royal Survivor", "longest"],
    ["Crown Snatcher", "steals"],
    ["Heavy Hitter", "hits"],
    ["Comeback King", "comeback"],
  ] as const;
  return (
    <section className="capture-results">
      <div ref={ceremony} className="capture-preview capture-ceremony" />
      <div className="capture-podium">
        {podium.map((p) => (
          <article key={p.id} data-place={p.place}>
            <Avatar id={seat(p.id)?.avatar ?? p.id} />
            <b>
              {p.place === 1 ? "♛ " : ""}
              {name(p.id)}
            </b>
            <span>
              #{p.place} · {p.score} điểm
            </span>
          </article>
        ))}
      </div>
      <ol>
        {result.map((p) => (
          <li key={p.id}>
            #{p.place} · {name(p.id)} · {p.score} điểm · {p.held.toFixed(1)}s
            giữ vương miện
          </li>
        ))}
      </ol>
      <div className="capture-awards">
        {titles.map(([title, key]) => {
          const best = Math.max(0, ...result.map((p) => p[key]));
          const winners = result.filter(
            (p) =>
              p[key] === best && (key === "score" ? p.place === 1 : best > 0),
          );
          return (
            winners.length > 0 && (
              <span key={key}>
                <b>{title}</b>
                {winners.map((p) => name(p.id)).join(", ")}
              </span>
            )
          );
        })}
      </div>
    </section>
  );
}
