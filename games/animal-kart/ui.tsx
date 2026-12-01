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
  colors,
  neutral,
  type Input,
  type RoomView,
  type World,
} from "../../packages/shared/model";
import { items, kartRules } from "./config";
import type { KartHud as DriverHud } from "./index";
import { courses, laps, trackById, type Track } from "./tracks";
import "./style.css";

const name = (room: RoomView, id: number) =>
  room.seats.find((p) => p.id === id)?.name ?? "";
const time = (n: number) => (n > 0 ? n.toFixed(1) + " s" : "—");
export function TrackPreview({ map }: { map: Track }) {
  const path = courses[map.id].map((p) => p.join(",")).join(" ");
  return (
    <svg
      className="kart-preview"
      viewBox="0 160 1920 780"
      aria-hidden="true"
      style={{ background: map.land }}
    >
      <polygon
        points={path}
        fill="none"
        stroke="#101a3155"
        strokeWidth={map.width + 54}
        strokeLinejoin="round"
        transform="translate(0 17)"
      />
      <polygon
        points={path}
        fill="none"
        stroke={map.accent}
        strokeWidth={map.width + 24}
        strokeLinejoin="round"
      />
      <polygon
        points={path}
        fill="none"
        stroke={map.road}
        strokeWidth={map.width}
        strokeLinejoin="round"
      />
      <polygon
        points={path}
        fill="none"
        stroke="#fff5df"
        strokeOpacity=".43"
        strokeWidth="5"
        strokeLinejoin="round"
        strokeDasharray="21 27"
      />
      <circle
        cx={map.nodes[0][0]}
        cy={map.nodes[0][1]}
        r={36}
        fill={map.accent}
      />
    </svg>
  );
}
export function KartParty({ room, world }: { room: RoomView; world?: World }) {
  const race = world?.kart;
  const map = trackById(race?.map ?? room.kartMap ?? "sunny");
  const drivers = Object.values(race?.cars ?? {}).sort(
    (a, b) => a.rank - b.rank,
  );
  const event = race?.event;
  const alert = race?.trackAlert;
  const leader = drivers[0];
  const lap = Math.min(laps, Math.max(1, leader?.lap ?? 1));
  const path = courses[map.id].map((point) => point.join(",")).join(" ");
  return (
    <div className="kart-hud" data-final={!!race?.finalLap}>
      {alert && world && world.t - alert.at < 3.6 && (
        <div className="kart-track-alert">
          <b>{alert.label}</b>
          <span>Tránh các vòng cảnh báo trên đường</span>
        </div>
      )}
      <div className="kart-race-meta">
        <small>ANIMAL KART RACING</small>
        <strong>{map.title}</strong>
        <svg
          className="kart-minimap"
          viewBox="0 110 1920 880"
          aria-label="Vị trí các tay đua trên đường đua"
          role="img"
        >
          <polygon
            points={path}
            fill="none"
            stroke={map.accent}
            strokeWidth="86"
            strokeLinejoin="round"
            opacity=".47"
          />
          <polygon
            points={path}
            fill="none"
            stroke="#e0f8f3"
            strokeWidth="27"
            strokeLinejoin="round"
          />
          {world?.players.map((player) => (
            <circle
              key={player.id}
              cx={player.x}
              cy={player.y}
              r={player.id === leader?.id ? 57 : 36}
              fill={colors[player.id]}
              stroke="#101c29"
              strokeWidth="18"
            />
          ))}
        </svg>
      </div>
      <div className="kart-race-clock">
        {room.phase === "COUNTDOWN" && (
          <div className="kart-start-lights" aria-hidden="true">
            {[3, 2, 1].map((number) => (
              <i key={number} data-on={room.count <= number} />
            ))}
          </div>
        )}
        <small>
          {race?.finishAt ? "Còn thời gian về đích" : "Thời gian đua"}
        </small>
        <b>
          {Math.max(
            0,
            Math.ceil(
              race?.finishAt
                ? race.finishAt - (world?.t ?? 0)
                : (world?.t ?? 0),
            ),
          )}
          s
        </b>
        <div className="kart-lap-pips" aria-label={`Vòng ${lap} trên ${laps}`}>
          {Array.from({ length: laps }, (_, index) => (
            <i key={index} data-active={index + 1 <= lap} />
          ))}
        </div>
        <span>
          {event && world && world.t - event.at < 1.7
            ? event.label + " · " + name(room, event.id)
            : race?.finalLap
              ? "FINAL LAP"
              : `${drivers.filter((c) => c.finished).length}/${room.seats.length} về đích`}
        </span>
      </div>
      <ol data-crowded={drivers.length > 6}>
        {drivers.map((car) => (
          <li
            key={car.id}
            data-leader={car.id === leader?.id}
            data-finished={!!car.finished}
            style={{ "--driver-color": colors[car.id] } as CSSProperties}
          >
            <b>{car.rank}</b>
            <Avatar
              id={room.seats.find((p) => p.id === car.id)?.avatar ?? car.id}
            />
            <span>{name(room, car.id)}</span>
            <small>
              {car.finished
                ? "✓"
                : `${Math.min(laps, Math.max(1, car.lap))}/${laps}`}
            </small>
          </li>
        ))}
      </ol>
    </div>
  );
}

type Button = "left" | "right" | "gas" | "brake" | "drift" | "item";
export function KartPad({ room, hud }: { room: RoomView; hud?: DriverHud }) {
  const lastImpact = useRef<number | undefined>(undefined);
  const priorItem = useRef(hud?.item);
  useEffect(() => {
    if (hud?.item && hud.item !== priorItem.current) navigator.vibrate?.(20);
    priorItem.current = hud?.item;
  }, [hud?.item]);
  useEffect(() => {
    const impact = hud?.impact;
    if (!impact || lastImpact.current === impact.at) return;
    lastImpact.current = impact.at;
    navigator.vibrate?.(impact.force > 0.55 ? [45, 35, 65] : 30);
  }, [hud?.impact?.at]);
  const [auto, setAuto] = useState(
    () => localStorage.getItem("arena.kart.auto") === "1",
  );
  const [down, setDown] = useState<Button[]>([]);
  const fingers = useRef(new Map<number, Button>());
  const keys = useRef(new Set<Button>());
  const focused = useRef(true);
  const run = room.phase === "PLAYING" && !room.paused && !hud?.finished;
  const send = (override?: Input) => {
    const held = [...fingers.current.values(), ...keys.current];
    if (socket.connected)
      socket.volatile.emit("input", {
        seq: nextInputSequence(),
        ...(override ?? {
          x: Number(held.includes("right")) - Number(held.includes("left")),
          y: 0,
          gas:
            held.includes("gas") ||
            (auto && run && focused.current && !document.hidden),
          brake: held.includes("brake"),
          drift: held.includes("drift"),
          action: held.includes("item"),
        }),
      });
  };
  const current = useRef(send);
  current.current = send;
  function reset() {
    fingers.current.clear();
    keys.current.clear();
    setDown([]);
    current.current(neutral());
  }
  useControllerInput(() => current.current(), reset);
  useEffect(() => {
    const blur = () => {
      focused.current = false;
    };
    const focus = () => {
      focused.current = true;
    };
    const mapping: Record<string, Button> = {
      ArrowLeft: "left",
      ArrowRight: "right",
      ArrowUp: "gas",
      ArrowDown: "brake",
      Shift: "drift",
      " ": "item",
    };
    const key = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLButtonElement
      )
        return;
      const pad = mapping[e.key];
      if (!pad) return;
      e.preventDefault();
      if (e.type === "keydown") keys.current.add(pad);
      else keys.current.delete(pad);
      current.current();
    };
    window.addEventListener("keydown", key);
    window.addEventListener("keyup", key);
    window.addEventListener("blur", blur);
    window.addEventListener("focus", focus);
    return () => {
      window.removeEventListener("keydown", key);
      window.removeEventListener("keyup", key);
      window.removeEventListener("blur", blur);
      window.removeEventListener("focus", focus);
    };
  }, []);
  function pointer(e: PointerEvent<HTMLButtonElement>, button: Button) {
    if (e.type === "pointerdown") {
      focused.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      fingers.current.set(e.pointerId, button);
    } else if (!fingers.current.delete(e.pointerId)) return;
    setDown([...fingers.current.values()]);
    send();
  }
  const button = (kind: Button, label: string, hint?: string) => (
    <button
      type="button"
      className={"kart-input kart-" + kind}
      aria-label={label}
      aria-pressed={down.includes(kind)}
      disabled={kind === "item" && !hud?.item}
      onPointerDown={(e) => pointer(e, kind)}
      onPointerUp={(e) => pointer(e, kind)}
      onPointerCancel={(e) => pointer(e, kind)}
      onLostPointerCapture={(e) => pointer(e, kind)}
    >
      <b>{label}</b>
      {hint && <small>{hint}</small>}
    </button>
  );
  if (hud?.finished && room.phase === "PLAYING")
    return (
      <section className="brief">
        <h1>Về đích hạng {hud.rank}</h1>
        <p>Hãy theo dõi các tay đua còn lại trên TV.</p>
      </section>
    );
  const status =
    room.phase === "COUNTDOWN"
      ? room.count === 1
        ? "Nhấn ga sát lúc xuất phát"
        : "Chờ nhịp ga xuất phát"
      : hud?.falling
        ? "Đang trở về checkpoint"
        : hud && hud.wrong > 0.72
          ? "WRONG WAY · Quay đầu"
          : hud?.missedCheckpoint
            ? "Chưa tính vòng · Bạn đã bỏ qua điểm kiểm tra"
            : hud?.finalLap
              ? "FINAL LAP"
              : (hud?.trackAlert ??
                (hud?.turboActive
                  ? "ĐANG TĂNG TỐC"
                  : (hud?.drift ?? 0) >= kartRules.driftCharge
                    ? "Nhả Drift để tăng tốc"
                    : "Đang đua"));
  return (
    <section
      className="kart-pad"
      aria-label="Tay cầm đua xe"
      data-boost={!!hud?.turboActive}
      data-final={!!hud?.finalLap}
      data-wrong={!!hud && hud.wrong > 0.72}
    >
      <div className="kart-pad-stats">
        <b>
          Hạng {hud?.rank ?? "—"}/{room.seats.length}
        </b>
        <b>
          Vòng {Math.min(laps, hud?.lap || 1)}/{laps}
        </b>
        <span className="kart-speedometer">
          <b>{Math.round(Math.abs(hud?.speed ?? 0) * 0.57)}</b> km/h{" "}
          <meter
            min={0}
            max={440}
            value={Math.abs(hud?.speed ?? 0)}
            aria-label="Tốc độ"
          />
        </span>
        <span>🟡 {hud?.coins ?? 0}/10</span>
      </div>
      <p className="kart-pad-status">
        {status}
        {hud?.impact && (
          <strong key={hud.impact.at} className="kart-pad-impact">
            {" "}
            · {hud.impact.kind}
          </strong>
        )}
      </p>
      <div className="kart-input-grid joystick-split">
        <div className="kart-steering">
          {button("left", "◀", "Trái")}
          {button("right", "▶", "Phải")}
        </div>
        <div className="kart-actions">
          {button("brake", "BRAKE", "Phanh / lùi")}
          {button("gas", "GAS", "Tăng tốc")}
          {button("drift", "DRIFT", "Giữ khi vào cua")}
          {button(
            "item",
            "ITEM",
            hud?.item ? items[hud.item].join(" ") : "Chưa có vật phẩm",
          )}
        </div>
      </div>
      <div className="kart-pad-footer">
        <label
          className="kart-charge"
          data-ready={(hud?.drift ?? 0) >= kartRules.driftCharge}
        >
          Mini Turbo{" "}
          <meter
            min={0}
            max={2.1}
            low={0.65}
            optimum={2.1}
            value={hud?.drift ?? 0}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={auto}
            onChange={(e) => {
              setAuto(e.target.checked);
              localStorage.setItem(
                "arena.kart.auto",
                e.target.checked ? "1" : "0",
              );
            }}
          />{" "}
          Tự tăng ga
        </label>
      </div>
    </section>
  );
}

export function KartResults({
  room,
  command,
}: {
  room: RoomView;
  command: (s: string) => void;
}) {
  const cars = room.kartResult?.cars ?? [];
  return (
    <div className="kart-results">
      <div className="kart-confetti" aria-hidden="true">
        {Array.from({ length: 16 }, (_, i) => (
          <i
            key={i}
            style={{ left: i * 6.2 + "%", animationDelay: i * 45 + "ms" }}
          />
        ))}
      </div>
      <div className="kart-podium">
        {cars.slice(0, 3).map((car) => (
          <div
            data-first={car.rank === 1}
            key={car.id}
            style={{ "--driver-color": colors[car.id] } as CSSProperties}
          >
            <Avatar
              id={room.seats.find((p) => p.id === car.id)?.avatar ?? car.id}
            />
            <span aria-hidden="true" className="kart-podium-chassis">
              ●━━●
            </span>
            <strong>
              #{car.rank} · {name(room, car.id)}
            </strong>
          </div>
        ))}
      </div>
      {cars.map((car) => (
        <div className="standing" key={car.id}>
          <b>
            #{car.rank} · {name(room, car.id)}
          </b>
          <span>
            {car.finished ? time(car.finished) : "Chưa về đích"} · Vòng nhanh{" "}
            {time(car.best)} · {car.used} vật phẩm · {car.overtakes} lần vượt
          </span>
        </div>
      ))}
      {room.phase === "FINAL_RESULT" && room.queue.length === 1 && (
        <div className="kart-result-actions">
          <button onClick={() => command("kartChangeMap")}>Đổi bản đồ</button>
        </div>
      )}
    </div>
  );
}
