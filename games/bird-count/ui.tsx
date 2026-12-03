import { useEffect, useRef, useState, type CSSProperties } from "react";
import { socket } from "../../packages/shared/client";
import { colors, type RoomView, type Seat } from "../../packages/shared/model";
import {
  advanceBird,
  compareBirdStandings,
  createBirdRound,
  regularRounds,
  type BirdView,
  type Flock,
} from ".";
import "./bird.css";

const roundLabel = (round: number) =>
  round > regularRounds
    ? "Ván phụ " + (round - regularRounds)
    : "Ván " + round + " / " + regularRounds;
const seconds = (value: number) => value.toFixed(1) + "s";

function Meadow({
  flock,
  view,
  paused,
}: {
  flock: Flock;
  view: BirdView;
  paused: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const moving = view.stage === "count" && !paused;
  const clock = useRef({
    elapsed: view.elapsed,
    received: performance.now(),
    moving,
  });
  if (clock.current.elapsed !== view.elapsed || clock.current.moving !== moving)
    clock.current = {
      elapsed: view.elapsed,
      received: performance.now(),
      moving,
    };
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const surface = canvas.current;
    if (!surface) return;
    let cancelled = false;
    let dispose: (() => void) | undefined;
    void import("./meadow")
      .then(({ mountMeadow }) => {
        if (cancelled) return;
        dispose = mountMeadow(surface, flock, () => {
          const { elapsed, received, moving } = clock.current;
          return (
            elapsed +
            (moving ? Math.min(0.22, (performance.now() - received) / 1000) : 0)
          );
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      dispose?.();
    };
  }, [flock]);
  return (
    <div className="bird-meadow">
      <canvas ref={canvas} role="img" aria-label="Đàn chim trên đồng cỏ" />
      {failed && (
        <p className="bird-render-error" role="alert">
          Không mở được sân 3D. Hãy bật tăng tốc đồ họa hoặc mở màn Party trong
          Chrome.
        </p>
      )}
      {view.stage !== "count" &&
        flock.birds.map((_, i) => (
          <span key={i} data-bird-number={i} className="bird-number">
            {i + 1}
          </span>
        ))}
    </div>
  );
}

function Board({
  view,
  flock,
  seats,
  paused = false,
  onReplay,
  onLobby,
}: {
  view: BirdView;
  flock?: Flock;
  seats: Seat[];
  paused?: boolean;
  onReplay?: () => void;
  onLobby?: () => void;
}) {
  const { stage } = view;
  const name = (id: number) =>
    seats.find((p) => p.id === id)?.name ?? "Ghế " + (id + 1);
  const ordered =
    stage === "final"
      ? [...view.entries].sort(compareBirdStandings)
      : view.ranks.map((id) => view.entries.find((e) => e.id === id)!);
  const players = view.entries.filter((e) => view.eligible.includes(e.id));
  const split = Math.ceil(players.length / 2);
  const side = (entries: typeof players) => (
    <div className="bird-side">
      {entries.map((e) => (
        <div
          className="bird-seat"
          key={e.id}
          style={{ "--seat": colors[e.id % colors.length] } as CSSProperties}
          data-status={
            e.correct === undefined ? "" : e.correct ? "correct" : "wrong"
          }
        >
          <strong>{name(e.id)}</strong>
          <b key={e.count}>{String(e.count).padStart(2, "0")}</b>
          <span>
            {seconds(e.at ?? view.elapsed)}
            {e.correct === undefined
              ? e.at === undefined
                ? ""
                : " · Đã chốt"
              : e.correct
                ? " · ✓ Đúng"
                : " · × Sai"}
          </span>
        </div>
      ))}
    </div>
  );
  return (
    <section className="bird-party" data-stage={stage}>
      <header className="bird-header">
        <div>
          <span>Bird Count</span>
          <strong>{roundLabel(view.round)}</strong>
        </div>
        <h1>
          {stage === "ready"
            ? "Chuẩn bị quan sát"
            : stage === "count"
              ? "Có bao nhiêu chú chim?"
              : stage === "final"
                ? "Bảng xếp hạng chung cuộc"
                : view.answer + " chú chim"}
        </h1>
        <div className="bird-time">
          <span>
            {stage === "count"
              ? "Đã chốt"
              : stage === "reveal"
                ? "Ván tiếp theo"
                : "Thời gian"}
          </span>
          <strong>
            {paused
              ? "Tạm dừng"
              : stage === "final"
                ? "Kết thúc"
                : stage === "count"
                  ? players.filter((e) => e.at !== undefined).length +
                    "/" +
                    players.length
                  : Math.ceil(view.left) + "s"}
          </strong>
        </div>
      </header>
      <div className="bird-layout" data-players={players.length}>
        {side(players.slice(0, split))}
        <div className="bird-field">
          {stage === "ready" ? (
            <div className="bird-ready">{Math.ceil(view.left)}</div>
          ) : (
            flock?.key === view.key && (
              <Meadow
                key={view.key}
                flock={flock}
                view={view}
                paused={paused}
              />
            )
          )}
          {(stage === "reveal" || stage === "final") && (
            <section className="bird-results">
              <h2>
                {stage === "final"
                  ? !ordered[0].points
                    ? "Cả phòng chưa có đáp án đúng"
                    : ordered[1] &&
                        compareBirdStandings(ordered[0], ordered[1]) === 0
                      ? "Đồng hạng nhất"
                      : name(ordered[0].id) + " chiến thắng"
                  : view.winner === undefined
                    ? "Chưa có đáp án đúng"
                    : name(view.winner) + " đếm đúng đầu tiên"}
              </h2>
              <ol>
                {ordered.map((item, i) => (
                  <li key={item.id}>
                    <span>
                      {stage === "final"
                        ? ordered.findIndex(
                            (e) => compareBirdStandings(e, item) === 0,
                          ) + 1
                        : i + 1}
                    </span>
                    <strong>{name(item.id)}</strong>
                    <span>
                      {stage === "final"
                        ? item.points +
                          " đúng" +
                          (item.points
                            ? " · " + seconds((item.correctTicks ?? 0) / 60)
                            : "")
                        : item.at === undefined
                          ? "Chưa chốt"
                          : item.count +
                            " chim · " +
                            seconds(item.at) +
                            (item.correct ? " ✓" : " ×")}
                    </span>
                  </li>
                ))}
              </ol>
              {stage === "final" && onReplay && (
                <div className="bird-result-actions">
                  <button className="primary" onClick={onReplay}>
                    Chơi lại
                  </button>
                  <button className="secondary" onClick={onLobby}>
                    Về phòng
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
        {side(players.slice(split))}
      </div>
    </section>
  );
}

export function BirdParty({
  room,
  command,
}: {
  room: RoomView;
  command: (action: string) => void;
}) {
  const [flock, setFlock] = useState<Flock>();
  const key = room.bird?.key;
  useEffect(() => {
    const sync = () => socket.connected && socket.emit("syncBirdFlock");
    socket.on("birdFlock", setFlock).on("seat", sync);
    sync();
    return () => {
      socket.off("birdFlock", setFlock).off("seat", sync);
    };
  }, [key]);
  return (
    room.bird && (
      <Board
        view={room.bird}
        flock={flock}
        seats={room.seats}
        paused={room.paused}
        onReplay={() => command("rematch")}
        onLobby={() => command("lobby")}
      />
    )
  );
}

export function BirdPhone({
  room,
  me,
  online,
}: {
  room: RoomView;
  me: Seat;
  online: boolean;
}) {
  const view = room.bird!;
  const entry = view.entries.find((e) => e.id === me.id);
  const [local, setLocal] = useState(0);
  const sent = useRef(0);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (
      !online ||
      room.paused ||
      view.stage !== "count" ||
      !entry ||
      entry.at !== undefined ||
      !view.eligible.includes(me.id) ||
      (!confirming && local <= entry.count)
    )
      return;
    // Repeat only the newest cumulative state until the authoritative echo catches up.
    const retry = setInterval(() => {
      if (socket.connected)
        socket.emit("birdAction", {
          key: view.key,
          count: sent.current,
          confirm: confirming,
        });
    }, 260);
    return () => clearInterval(retry);
  }, [
    online,
    room.paused,
    view.stage,
    view.key,
    view.eligible,
    entry?.at,
    entry?.count,
    me.id,
    confirming,
    local,
  ]);
  const count = Math.max(entry?.count ?? 0, local);
  const eligible = view.eligible.includes(me.id);
  const active =
    online &&
    !room.paused &&
    view.stage === "count" &&
    eligible &&
    entry?.at === undefined &&
    !confirming;
  function action(confirm: boolean) {
    if (!active || !socket.connected) return;
    const total = Math.min(
      60,
      Math.max(sent.current, count) + (confirm ? 0 : 1),
    );
    sent.current = total;
    setLocal(total);
    if (confirm) setConfirming(true);
    else navigator.vibrate?.(12);
    socket.emit("birdAction", { key: view.key, count: total, confirm });
  }
  const rank = view.ranks.indexOf(me.id);
  const status = !online
    ? "Đang kết nối lại"
    : room.paused
      ? "Tạm dừng"
      : !eligible
        ? "Đang theo dõi ván phụ"
        : entry?.correct === true
          ? "✓ Chính xác"
          : entry?.correct === false
            ? "× Sai đáp án"
            : entry?.at !== undefined
              ? "Đã chốt · Chờ mọi người"
              : view.stage === "ready"
                ? "Nhìn lên màn Party"
                : view.stage === "count"
                  ? confirming
                    ? "Đang chốt…"
                    : "Đếm từng chú chim"
                  : "Đã kết thúc ván";
  return (
    <main
      className="bird-phone"
      style={{ "--seat": colors[me.id % colors.length] } as CSSProperties}
    >
      <section className="bird-readout">
        <p>
          {roundLabel(view.round)} · <strong>{me.name}</strong>
        </p>
        <b key={count}>{String(count).padStart(2, "0")}</b>
        <span>
          {seconds(entry?.at ?? view.elapsed)} · {entry?.points ?? 0} điểm
        </span>
        <strong role="status">
          {status}
          {rank >= 0 ? " · #" + (rank + 1) : ""}
        </strong>
      </section>
      <div className="bird-buttons">
        <button disabled={!active} onClick={() => action(true)}>
          CONFIRM <span>Chốt đáp án</span>
        </button>
        <button disabled={!active || count >= 60} onClick={() => action(false)}>
          <b>+1</b> COUNT
        </button>
      </div>
    </main>
  );
}

const sampleSeats: Seat[] = [
  { id: 0, name: "Bot Mây", ready: true, online: true },
  { id: 1, name: "Bot Nắng", ready: true, online: true },
];
export function BirdDemo() {
  const [sample, setSample] = useState<{ view: BirdView; flock: Flock }>();
  useEffect(() => {
    let i = 0;
    const build = () =>
      createBirdRound(
        "demo-" + ++i,
        1,
        sampleSeats.map(({ id }) => ({ id, points: 0, count: 0 })),
        [0, 1],
        Math.random,
        [0, 1],
      );
    let match = build();
    const timer = setInterval(() => {
      if (document.hidden) return;
      advanceBird(match, 0.1);
      if (match.view.stage === "reveal" && match.view.left <= 1e-6)
        match = build();
      setSample({ view: { ...match.view }, flock: match.flock });
    }, 100);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="bird-demo">
      {sample && <Board {...sample} seats={sampleSeats} />}
    </div>
  );
}
