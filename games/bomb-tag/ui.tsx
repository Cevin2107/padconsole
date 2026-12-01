import { Avatar } from "../../packages/shared/chrome";
import type { RoomView, World } from "../../packages/shared/model";
import "./style.css";

export function BombHud({ room, world }: { room: RoomView; world?: World }) {
  const state = world?.tag;
  const alive = world?.players.filter((p) => p.alive) ?? room.seats;
  const name = (id?: number) => room.seats.find((p) => p.id === id)?.name;
  const seconds =
    state && world && world.holder >= 0
      ? Math.max(0, Math.ceil(state.expires - world.t))
      : 0;
  const fuse =
    state && world && world.holder >= 0
      ? Math.max(
          0,
          (state.expires - world.t) /
            Math.max(1, state.expires - (state.armedAt ?? state.expires - 20)),
        )
      : 0;
  const event = state?.event;
  const pass = event?.kind === "pass" && world && world.t - event.at < 1.2;
  const eliminated = event?.kind === "out" && world && world.t - event.at < 1.6;
  return (
    <div className="tag-hud" data-urgent={seconds > 0 && seconds <= 5}>
      <div className="tag-broadcast">
        <strong>Bomb Tag</strong>
        <small>Vòng {state?.round ?? 1}</small>
      </div>
      <div className="tag-clock" data-urgent={seconds > 0 && seconds <= 5}>
        <small>Bom phát nổ sau</small>
        <b>{seconds ? seconds + " s" : "—"}</b>
        <div className="tag-fuse" aria-hidden="true">
          <i style={{ width: `${fuse * 100}%` }} />
        </div>
      </div>
      <div className="tag-status">
        <strong>
          {alive.length}/{room.seats.length} còn sống
        </strong>{" "}
        <div className="tag-roster">
          {room.seats.map((p) => (
            <span
              key={p.id}
              title={p.name}
              data-holder={p.id === world?.holder}
              data-eliminated={!alive.some((player) => player.id === p.id)}
            >
              <Avatar id={p.avatar ?? p.id} />
            </span>
          ))}
        </div>
      </div>
      <p>
        {world?.done
          ? name(alive[0]?.id) + " chiến thắng!"
          : eliminated
            ? name(event.from) + " đã bị loại!"
            : world && world.holder >= 0
              ? name(world.holder) + " đang giữ bom!"
              : "Chuẩn bị vòng tiếp theo"}
        {pass && (
          <span>
            {name(event.from)} → {name(event.to)}
          </span>
        )}
        {alive.length === 2 && !world?.done && <span>HAI NGƯỜI CUỐI</span>}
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
