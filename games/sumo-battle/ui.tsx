import type { CSSProperties } from "react";
import type { MapName, RoomView, World } from "../../packages/shared/model";
import { sumoColors, sumoMaps, sumoMarks } from "./config";

export function Wrestler({ id }: { id: number }) {
  return (
    <span
      aria-hidden="true"
      className="sumo-avatar"
      style={{ "--sumo-row": (id * 100) / 9 + "%" } as CSSProperties}
    />
  );
}
export function SumoHud({
  room,
  world,
  seconds,
  pause,
}: {
  room: RoomView;
  world?: World;
  seconds: number;
  pause: () => void;
}) {
  const players = room.seats.map((seat) => ({
    ...seat,
    alive: world?.players.find((p) => p.id === seat.id)?.alive ?? true,
  }));
  const flags = (side: typeof players) =>
    side.map((p) => (
      <div
        className="sumo-flag"
        data-out={!p.alive}
        key={p.id}
        style={{ "--flag": sumoColors[p.id] } as CSSProperties}
      >
        <Wrestler id={p.avatar ?? p.id} />
        <div>
          <b>
            {sumoMarks[p.id]} {p.name}
          </b>
          <small>
            {!p.alive ? "Đã rơi" : !p.online ? "Mất kết nối" : "Trên đảo"}
          </small>
        </div>
        <strong>
          {(room.match[p.id] ?? 0) + (world?.done && p.alive ? 1 : 0)}
        </strong>
      </div>
    ));
  const split = Math.ceil(players.length / 2);
  return (
    <div className="sumo-hud">
      <div className="sumo-clock">
        <small>
          HIỆP {room.round}/{room.rounds}
        </small>
        <span data-urgent={seconds <= 10}>
          {Math.floor(seconds / 60)
            .toString()
            .padStart(2, "0")}
          :{(seconds % 60).toString().padStart(2, "0")}
        </span>
        {room.phase !== "TIME_UP" && (
          <button className="compact secondary" onClick={pause}>
            {room.paused ? "Tiếp tục" : "Tạm dừng"}
          </button>
        )}
      </div>
      <div className="sumo-flags left">{flags(players.slice(0, split))}</div>
      <div className="sumo-flags right">{flags(players.slice(split))}</div>
    </div>
  );
}
export function SumoTutorial({ map }: { map: MapName }) {
  return (
    <div className="sumo-tutorial">
      <div className="sumo-demo" aria-hidden="true">
        <div>
          <Wrestler id={0} />
        </div>
        <div>
          <Wrestler id={1} />
        </div>
      </div>
      <div>
        <p>Di chuyển bằng joystick.</p>
        <p>Nhấn DASH để đẩy đối thủ.</p>
        <p>
          <strong>{sumoMaps[map].title}</strong> · {sumoMaps[map].hint}
        </p>
      </div>
    </div>
  );
}
export function SumoResults({ room }: { room: RoomView }) {
  const points = (id: number) => room.match[id] ?? 0;
  const rank = (id: number) =>
    1 + room.seats.filter((p) => points(p.id) > points(id)).length;
  return (
    <>
      <div className="sumo-podium">
        {room.seats
          .filter((p) => rank(p.id) === 1)
          .map((p) => (
            <div key={p.id}>
              <Wrestler id={p.avatar ?? p.id} />
              <b>
                #{rank(p.id)} · {p.name}
              </b>
            </div>
          ))}
      </div>
      {[...room.seats]
        .sort((a, b) => points(b.id) - points(a.id))
        .map((p) => (
          <div className="standing sumo-standing" key={p.id}>
            <Wrestler id={p.avatar ?? p.id} />
            <b>
              #{rank(p.id)} · {p.name}
            </b>
            <span>
              {points(p.id)} điểm · {room.sumoResult?.[p.id]?.knockouts ?? 0} KO
              · {Math.floor(room.sumoResult?.[p.id]?.survived ?? 0)} giây trụ
              {room.queue.length > 1 &&
                " · Giải " + Number((room.points[p.id] ?? 0).toFixed(1))}
            </span>
          </div>
        ))}
    </>
  );
}
