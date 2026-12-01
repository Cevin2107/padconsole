import { useRef } from "react";
import { Avatar } from "../../packages/shared/chrome";
import { nextInputSequence, socket } from "../../packages/shared/client";
import { useControllerInput } from "../../packages/shared/controller-input";
import { Joystick, useJoystick } from "../../packages/shared/joystick";
import {
  colors,
  neutral,
  type Input,
  type RoomView,
  type World,
} from "../../packages/shared/model";
import { roundSeconds, type ForkliftHud } from "./index";
import "./style.css";

export function ForkliftPreview() {
  return (
    <div className="fork-preview" aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <span>BUSY WAREHOUSE</span>
    </div>
  );
}

export function ForkliftParty({
  room,
  world,
}: {
  room: RoomView;
  world?: World;
}) {
  const state = world?.forklift;
  const time =
    state && world
      ? Math.max(0, Math.ceil(state.roundEnd - world.t))
      : roundSeconds;
  const leaderboard = (world?.players ?? [])
    .filter((p) => p.alive)
    .sort(
      (a, b) =>
        (state?.trucks[b.id].delivered ?? 0) -
          (state?.trucks[a.id].delivered ?? 0) || b.score - a.score,
    );
  const out =
    state?.lastOut && world && world.t - state.lastOut.at < 3
      ? room.seats.find((p) => p.id === state.lastOut?.id)?.name
      : undefined;
  return (
    <div className="fork-overlay">
      <header>
        <b>Busy Warehouse</b>
        <small>
          Vòng {state?.round ?? 1} · Còn{" "}
          {world ? leaderboard.length : room.seats.length} xe
        </small>
      </header>
      <div
        className="fork-clock"
        data-final={time <= 5}
        aria-label="Thời gian còn lại"
      >
        {Math.floor(time / 60)}:{String(time % 60).padStart(2, "0")}
        {leaderboard.length === 2 && <small>CHUNG KẾT</small>}
      </div>
      {out && (
        <div className="fork-out" role="status">
          {out} đã bị loại
        </div>
      )}
      <ol className="fork-ranking" aria-label="Số kiện đã giao trong vòng">
        {leaderboard.map((p) => (
          <li key={p.id}>
            <i style={{ background: colors[p.id % colors.length] }} />
            <span>{p.name}</span>
            <b>{state?.trucks[p.id].delivered ?? 0} kiện</b>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ForkliftPad({ hud }: { hud?: ForkliftHud }) {
  const input = useRef<Input>(neutral());
  const send = (reliable = false) => {
    if (socket.connected)
      (reliable ? socket : socket.volatile).emit("input", {
        ...input.current,
        seq: nextInputSequence(),
      });
  };
  const joystick = useJoystick((x, y, edge) => {
    Object.assign(input.current, { x, y });
    if (edge) send(true);
  });
  useControllerInput(
    () => send(),
    () => {
      input.current = neutral();
      joystick.reset();
      send(true);
    },
  );
  if (hud?.eliminated)
    return (
      <div className="phone-state">
        <h1>Bạn đã bị loại</h1>
        <p>Hạng {hud.rank}. Theo dõi những xe còn lại trên màn hình chung.</p>
      </div>
    );
  const keys = [
    ["forkUp", "↑ NÂNG", "Giữ để nâng", false],
    ["forkDown", "↓ HẠ", "Giữ để hạ", false],
    [
      "forkFling",
      "HẤT",
      hud?.fling ? hud.fling.toFixed(1) + " s" : "Hất pallet",
      !hud?.mass || !!hud.fling,
    ],
    [
      "forkBoost",
      "BOOST",
      hud?.boost ? hud.boost.toFixed(1) + " s" : "Tăng tốc",
      !!hud?.boost,
    ],
    ...(hud?.stuck
      ? [["forkReset", "CỨU HỘ", "Đưa xe về ô giao", false] as const]
      : []),
  ] as const;
  return (
    <div className="fork-pad">
      <div className="fork-phone">
        <b>{hud?.delivered ?? 0} kiện</b>
        <span>Hạng {hud?.rank ?? "–"}</span>
        <span>Càng {(hud?.height ?? 0).toFixed(1)} m</span>
        <span>{((hud?.speed ?? 0) * 3.6).toFixed(0)} km/h</span>
        <span>{hud?.mass ? "Tải " + hud.mass : "Càng trống"}</span>
        {hud?.unstable && (
          <strong role="status">Hạ càng để giữ thăng bằng</strong>
        )}
      </div>
      <div className="pad-split joystick-split">
        <Joystick {...joystick.props} />
        <div className="fork-actions">
          {keys.map(([key, label, sub, disabled]) => {
            const release = () => {
              if (input.current[key]) {
                input.current[key] = false;
                send(true);
              }
            };
            return (
              <button
                key={key}
                type="button"
                data-action={key}
                aria-disabled={disabled}
                onPointerDown={(e) => {
                  if (disabled || e.button !== 0 || input.current[key]) return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  input.current[key] = true;
                  send(true);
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
    </div>
  );
}

export function ForkliftResults({ room }: { room: RoomView }) {
  return (
    <div className="fork-results">
      {room.forkliftResult?.[0] && (
        <h2>
          {room.seats.find((s) => s.id === room.forkliftResult?.[0].id)?.name}{" "}
          chiến thắng!
        </h2>
      )}
      {room.forkliftResult?.map((p) => {
        const seat = room.seats.find((s) => s.id === p.id);
        return (
          <div className="standing" key={p.id}>
            <Avatar id={seat?.avatar ?? p.id} />
            <b>
              #{p.rank} · {seat?.name}
            </b>
            <span>
              {p.score} điểm · {p.delivered} kiện
            </span>
          </div>
        );
      })}
    </div>
  );
}
