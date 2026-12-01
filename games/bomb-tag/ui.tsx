import { Avatar } from "../../packages/shared/chrome";
import type { RoomView, World } from "../../packages/shared/model";
import "./style.css";

export function BombHud({
  room,
  world,
  pause,
}: {
  room: RoomView;
  world?: World;
  pause: () => void;
}) {
  const state = world?.tag;
  const alive = world?.players.filter((p) => p.alive) ?? room.seats;
  const name = (id?: number) => room.seats.find((p) => p.id === id)?.name;
  const seconds =
    state && world && world.holder >= 0
      ? Math.max(0, Math.ceil(state.expires - world.t))
      : 0;
  const event = state?.event;
  const eliminated = event?.kind === "out" && world && world.t - event.at < 1.6;
  return (
    <div className="tag-hud">
      <div>
        <strong>Bomb Tag</strong>
        <small>Vòng {state?.round ?? 1}</small>
      </div>
      <div className="tag-clock" data-urgent={seconds > 0 && seconds <= 5}>
        <small>Bom phát nổ sau</small>
        <b>{seconds ? seconds + " s" : "—"}</b>
      </div>
      <div className="tag-status">
        <strong>
          {alive.length}/{room.seats.length} còn sống
        </strong>
        <button className="compact secondary" onClick={pause}>
          Tạm dừng
        </button>
      </div>
      <p>
        {world?.done
          ? name(alive[0]?.id) + " chiến thắng!"
          : eliminated
            ? name(event.from) + " đã bị loại!"
            : world && world.holder >= 0
              ? name(world.holder) + " đang giữ bom!"
              : "Chuẩn bị vòng tiếp theo"}
        {alive.length === 2 && !world?.done && <span>FINAL TWO!</span>}
        {state &&
          world &&
          state.shrinkAt > world.t &&
          state.scale > state.targetScale && <span>Sàn sắp thu hẹp</span>}
      </p>
    </div>
  );
}

export function BombResults({ room }: { room: RoomView }) {
  const result = room.tagResult!;
  const winner = room.seats.find((p) => p.id === result.winner);
  return (
    <>
      {winner && (
        <div className="tag-winner">
          <div aria-hidden="true" className="tag-confetti">
            {Array.from({ length: 12 }, (_, i) => (
              <i
                key={i}
                style={{ left: `${i * 8}%`, animationDelay: `${i * 75}ms` }}
              />
            ))}
          </div>
          <Avatar id={winner.avatar ?? winner.id} />
          <strong>{winner.name} chiến thắng!</strong>
        </div>
      )}
      {result.order.map((id, i) => {
        const p = room.seats.find((seat) => seat.id === id);
        return (
          p && (
            <div className="standing" key={id}>
              <Avatar id={p.avatar ?? id} />
              <b>
                #{i + 1} · {p.name}
              </b>
              <span>{result.passes[id] ?? 0} lần truyền bom</span>
            </div>
          )
        );
      })}
    </>
  );
}
