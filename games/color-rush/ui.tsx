import { Avatar } from "../../packages/shared/chrome";
import type { RoomView, World } from "../../packages/shared/model";
import { territoryColors, territoryMarks } from "./config";

export function TerritoryHud({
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
  const grid = world?.territory;
  const total = grid ? grid.rows * grid.cols : 1;
  const group = (start: number, end: number) =>
    room.seats.slice(start, end).map((p) => (
      <div className="territory-seat" key={p.id}>
        <Avatar id={p.avatar ?? p.id} />
        <div>
          <b>
            {territoryMarks[p.id]} {p.name}
          </b>
          <strong style={{ color: territoryColors[p.id] }}>
            {world?.players.find((a) => a.id === p.id)?.score ?? 0}
          </strong>
        </div>
      </div>
    ));
  return (
    <div className="territory-hud" data-crowded={room.seats.length > 6}>
      <div className="territory-seats">
        {group(0, Math.ceil(room.seats.length / 2))}
      </div>
      <div className="temple-clock">
        <small>
          HIỆP {room.round}/{room.rounds}
        </small>
        <strong data-urgent={seconds <= 10}>
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </strong>
        {room.phase !== "TIME_UP" && (
          <button className="compact secondary" onClick={pause}>
            {room.paused ? "Tiếp tục" : "Tạm dừng"}
          </button>
        )}
      </div>
      <div className="territory-seats">
        {group(Math.ceil(room.seats.length / 2), 10)}
      </div>
      <div className="territory-bar" aria-label="Tỷ lệ lãnh thổ">
        {room.seats.map((p) => (
          <i
            key={p.id}
            style={{
              background: territoryColors[p.id],
              width: (100 * (grid?.stats[p.id]?.owned ?? 0)) / total + "%",
            }}
          />
        ))}
      </div>
    </div>
  );
}

export function TerritoryResults({ room }: { room: RoomView }) {
  const result = room.territoryResult;
  if (!result) return null;
  const { board, scores } = result;
  const order = [...room.seats].sort(
    (a, b) =>
      Number(board.stats[a.id]?.dnf) - Number(board.stats[b.id]?.dnf) ||
      (room.match[b.id] ?? 0) - (room.match[a.id] ?? 0),
  );
  const leaders = order.filter((p) => !board.stats[p.id]?.dnf);
  const rank = (id: number) =>
    1 +
    leaders.filter((p) => (room.match[p.id] ?? 0) > (room.match[id] ?? 0))
      .length;
  const highest = (field: "stolen" | "distance" | "owned") =>
    leaders
      .filter(
        (p) =>
          board.stats[p.id]?.[field] ===
            Math.max(
              0,
              ...leaders.map((a) => board.stats[a.id]?.[field] ?? 0),
            ) && board.stats[p.id]?.[field] > 0,
      )
      .map((p) => p.name)
      .join(", ");
  const awards = [
    ["Paint Master", highest("owned")],
    ["The Thief", highest("stolen")],
    ["Speed Demon", highest("distance")],
    [
      "Comeback King",
      room.seats
        .filter((p) => result.comeback.includes(p.id))
        .map((p) => p.name)
        .join(", "),
    ],
  ];
  if (result.aborted)
    return (
      <p>Đã dừng trận vì phòng còn dưới hai người kết nối trong 30 giây.</p>
    );
  return (
    <>
      <div className="paint-podium">
        {leaders
          .filter((p) => rank(p.id) <= 3)
          .map((p) => (
            <div key={p.id} data-winner={rank(p.id) === 1}>
              <Avatar id={p.avatar ?? p.id} />
              <strong>
                #{rank(p.id)} · {p.name}
              </strong>
            </div>
          ))}
      </div>
      <div className="paint-summary">
        <div
          className="paint-map"
          aria-label="Bản đồ cuối hiệp"
          style={{ gridTemplateColumns: "repeat(" + board.cols + ",1fr)" }}
        >
          {board.tiles.map((t) => (
            <span
              key={t.id}
              style={{
                background: t.owner < 0 ? "#63555a" : territoryColors[t.owner],
              }}
            />
          ))}
        </div>
        <div>
          {awards
            .filter(([, name]) => name)
            .map(([title, name]) => (
              <p key={title}>
                <b>{title}</b> · {name}
              </p>
            ))}
        </div>
      </div>
      {order.map((p) => {
        const s = board.stats[p.id];
        if (!s) return null;
        return (
          <div className="standing paint-standing" key={p.id}>
            <Avatar id={p.avatar ?? p.id} />
            <b>
              {s.dnf ? "DNF" : "#" + rank(p.id)} · {p.name}
            </b>
            <span>
              {scores[p.id] ?? 0} điểm ô · {s.owned} ô (
              {Math.round((100 * s.owned) / board.tiles.length)}%) · Cướp{" "}
              {s.stolen} · Đỉnh {s.peak}
              <br />
              Hiệp {Number((room.roundScore[p.id] ?? 0).toFixed(1))} · Trận{" "}
              {Number((room.match[p.id] ?? 0).toFixed(1))}
            </span>
          </div>
        );
      })}
    </>
  );
}
