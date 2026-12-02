import { useEffect, useRef, type PointerEvent } from "react";
import { sendControllerInput, socket } from "../../packages/shared/client";
import { useControllerInput } from "../../packages/shared/controller-input";
import { Avatar } from "../../packages/shared/chrome";
import type { RoomView, World } from "../../packages/shared/model";
import type { ParkHud } from "./index";
import { parkWorld, parkWorlds, type ParkWorldId } from "./levels";
import { drawParkWorld } from "./scene";
import "./style.css";

export function ParkPreview({ world = "meadow", stage = 0 }: { world?: ParkWorldId; stage?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    const chapter = parkWorld(world);
    if (g) { g.setTransform(.3, 0, 0, .3, 0, 0); drawParkWorld(g, 10, chapter.levels[stage], chapter.id); }
  }, [world, stage]);
  return <canvas ref={canvas} className="park-preview" width={480} height={270} aria-label={parkWorld(world).title} />;
}

export function ParkSelection({ room, player }: { room: RoomView; player?: number }) {
  const chapter = parkWorld(room.parkWorld);
  const best = room.parkBest?.[chapter.id];
  const selector = room.seats.find(seat => seat.online && !seat.bot);
  const selected = chapter.levels[room.parkStart ?? 0];
  if (player === undefined || selector?.id !== player) return <section className="park-picker" aria-label="Bản đồ Animal Park">
    <header><ParkPreview world={chapter.id} stage={room.parkStart ?? 0} /><div>
      <h2>{chapter.title}</h2><p>{selected.title}</p>
      <small>{selector ? "Chọn trên tay cầm của " + selector.name : "Kết nối một tay cầm để chọn màn."}</small>
    </div></header>
  </section>;
  return <section className="park-picker" aria-label="Chọn màn Animal Park">
    <h2>Chọn thế giới</h2>
    <div className="park-worlds">{parkWorlds.map(world => <button className="secondary park-world-choice" key={world.id}
      type="button" aria-pressed={chapter.id === world.id} onClick={() => socket.emit("parkPick", { world: world.id })}>
      <ParkPreview world={world.id} />
      <span><strong>{world.title}</strong><small>{world.focus}</small>
        <small>Độ khó {world.difficulty}/5 · {Object.keys(room.parkBest?.[world.id] ?? {}).length}/{world.levels.length} màn</small>
      </span>
    </button>)}</div>
    <h3>Màn chơi · {chapter.title}</h3>
    <div className="park-levels">{chapter.levels.map((level, i) => <button className="secondary" type="button" key={level.title}
      aria-pressed={(room.parkStart ?? 0) === i} onClick={() => socket.emit("parkPick", { world: chapter.id, stage: i })}>
      <ParkPreview world={chapter.id} stage={i} />
      <span><strong>{i + 1}. {level.title}</strong><small>2–8 người · {best?.[i] === undefined ? "Chưa vượt" : "Kỷ lục " + best[i].toFixed(1) + " giây"}</small></span>
    </button>)}</div>
  </section>;
}
export function ParkParty({ world }: { world?: World }) {
  const state = world?.park;
  if (!world || !state) return null;
  const chapter = parkWorld(state.world);
  const ready = world.players.filter(p => state.runners[p.id].inDoor).length;
  return <div className="park-hud">
    <header><span>{chapter.title.toLocaleUpperCase("vi-VN")} · {state.index + 1}/{chapter.levels.length}</span><strong>{state.level.title}</strong></header>
    <div className="park-objectives"><b>Chìa khóa {state.keys.filter(k => k.owner !== undefined).length}/{state.keys.length}</b><span>Ở cổng {ready}/{world.players.length}</span></div>
    <p className="park-hint">{state.level.hint}</p>
    {(state.transition || state.waiting) && <div className="park-banner" role="status">
      <strong>{state.waiting ? "Đang chờ đồng đội kết nối lại" : state.transition?.kind === "clear" ? "Cả đội vượt ải!" : "Cùng thử lại!"}</strong>
      <span>{state.waiting ? "Giữ nguyên vị trí và chìa khóa." : state.transition?.kind === "clear" ? "Đã đưa toàn đội vào cổng." : "Cả đội sẽ trở về điểm xuất phát."}</span>
    </div>}
  </div>;
}
export function ParkPad({ hud }: { hud?: ParkHud }) {
  const touches = useRef(new Map<number, "left" | "right" | "jump" | "ping">());
  const send = () => {
    const pressed = [...touches.current.values()], jump = pressed.includes("jump");
    sendControllerInput({ x: Number(pressed.includes("right")) - Number(pressed.includes("left")), y: 0, action: jump, shoot: jump, sprint: pressed.includes("ping") });
  };
  useControllerInput(send, () => { touches.current.clear(); send(); });
  const bind = (key: "left" | "right" | "jump" | "ping") => {
    const release = (e: PointerEvent<HTMLButtonElement>) => { if (touches.current.delete(e.pointerId)) { e.currentTarget.removeAttribute("data-pressed"); send(); } };
    return {
      onPointerDown(e: PointerEvent<HTMLButtonElement>) {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        touches.current.set(e.pointerId, key);
        e.currentTarget.dataset.pressed = "true";
        send();
      },
      onPointerUp: release, onPointerCancel: release, onLostPointerCapture: release,
    };
  };
  const stage = hud?.index ?? 0;
  return <section className="park-pad">
    <div className="park-pad-status"><b>Màn {stage + 1} · {parkWorld(hud?.world).levels[stage].title}</b>
      <span>{hud?.waiting ? "Chờ kết nối lại" : hud?.transition === "clear" ? "Cả đội vượt ải!" : hud?.transition === "retry" ? "Chuẩn bị thử lại" : hud?.arrived ? "Chờ đồng đội ở cổng" : hud?.key ? "Bạn đang giữ chìa khóa" : hud?.rope ? "Đang nối dây với cả đội" : "Nhìn màn hình Party"}</span>
    </div>
    <div className="park-pad-controls">
      <div><button type="button" aria-label="Sang trái" {...bind("left")}>◀</button><button type="button" aria-label="Sang phải" {...bind("right")}>▶</button></div>
      <div><button type="button" {...bind("ping")}>Chờ mình!</button><button type="button" {...bind("jump")} className="park-jump">NHẢY</button></div>
    </div>
  </section>;
}
export function ParkResults({ room }: { room: RoomView }) {
  const result = room.parkResult;
  if (!result) return null;
  return <section className="park-results"><h2>{(result.complete ? "Hoàn thành " : "Hành trình ") + parkWorld(room.parkWorld).title}</h2>
    <div>{room.seats.map(p => <Avatar key={p.id} id={p.avatar ?? p.id} />)}</div>
    <p>{result.cleared} màn đã vượt · {result.tries} lượt thử · {Math.round(result.seconds)} giây</p>
  </section>;
}

