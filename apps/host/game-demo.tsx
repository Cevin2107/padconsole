import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { createBrain, botInput } from "../server/bots";
import { nextCards, playCardBotTurn, publicCards } from "../server/cards";
import { cardLabel } from "../../packages/cards/deck";
import type { PublicCards } from "../../packages/cards/protocol";
import { maps, type RoomView, type World } from "../../packages/shared/model";
import { games } from "../../packages/shared/registry";
import { newWorld, tick } from "../../packages/shared/physics";
import { zombieAdvance } from "../../games/zombie-survival";
import { loadRenderer, type Renderer } from "./board";
import "./game-demo.css";

const pads: Record<string, [string, string][]> = {
  "bird-count": [["COUNT","Mỗi chú chim nhấn +1"],["CONFIRM","Chốt số chim đã đếm"]],
  sumo: [["Joystick","Di chuyển"],["DASH","Lao để đẩy đối thủ"]],
  color: [["Joystick","Chạy qua ô để tô màu"],["DASH","Lướt qua nhiều ô"]],
  "bomb-tag": [["Joystick","Đuổi theo hoặc né người giữ bom"],["DASH","Lao nhanh để đổi hướng"]],
  "animal-park": [["◀","Đi trái"],["▶","Đi phải"],["NHẢY","Giữ để nhảy cao hơn"],["Chờ mình!","Báo đồng đội đợi"]],
  "symbol-survival": [["Joystick","Chạy tới ô an toàn"],["LƯỚT","Vượt ô trống"],["ĐẨY","Đẩy người đứng gần"]],
  "forklift-frenzy": [["Joystick","Lái xe và lùi"],["NÂNG","Nâng pallet"],["HẠ","Hạ pallet"],["HẤT","Tung pallet"],["BOOST","Tăng tốc"]],
  "gift-thief": [["Joystick","Chạy và tiếp cận kho"],["NHẶT / THẢ","Nhặt hoặc thả quà"],["ĐẤM","Làm đối thủ rơi quà"],["DASH","Lao nhanh"],["VẬT PHẨM","Dùng vật phẩm"]],
  "crown-capture": [["Joystick","Chạy tới vương miện"],["PUNCH","Đấm, giữ để tích lực"],["DASH","Lao nhanh"],["ITEM","Dùng vật phẩm"]],
  "animal-kart": [["◀","Lái trái"],["▶","Lái phải"],["GAS","Giữ để tăng ga"],["BRAKE","Phanh hoặc lùi"],["DRIFT","Trượt khi vào cua"],["ITEM","Dùng vật phẩm"]],
  "animal-football": [["Joystick","Di chuyển"],["SPRINT","Chạy nhanh"],["PASS","Chuyền bóng"],["SHOOT","Giữ rồi thả để sút"],["SKILL","Dùng kỹ năng"]],
  "animal-kitchen": [["Joystick","Di chuyển"],["NHẶT / ĐẶT","Chuyển nguyên liệu"],["LÀM","Thái, rửa hoặc dập lửa"],["NÉM","Chuyền đồ"],["LƯỚT","Di chuyển nhanh"]],
  zombie: [["Joystick","Di chuyển, tự động tấn công"],["DASH","Né quái"],["SKILL","Dùng kỹ năng vũ khí"],["REVIVE","Giữ cạnh đồng đội bị hạ"]],
  "poker-holdem": [["Bài của bạn","Xem hai lá bài riêng"],["Fold","Bỏ bài"],["Check / Call","Qua lượt hoặc theo cược"],["Raise","Tăng cược"],["All-in","Đặt toàn bộ chip"]],
  "tien-len-south": [["Bài của bạn","Chạm để chọn bộ bài"],["Đánh bài","Đánh bộ đang chọn"],["Bỏ lượt","Nhường lượt"]],
  "tien-len-north": [["Bài của bạn","Chọn bộ hợp luật miền Bắc"],["Đánh bài","Đánh bộ đang chọn"],["Bỏ lượt","Nhường lượt"]],
  "vietnamese-tan": [["Bài của bạn","Chọn lá để tấn hoặc đỡ"],["Tấn","Đánh lá tấn"],["Đỡ","Chặn lá đang bị tấn"],["Ôm bài","Nhận bài trên bàn"]],
};
const BirdDemo = lazy(() => import("../../games/bird-count/ui").then(m => ({ default: m.BirdDemo })));
const seats = Array.from({ length: 4 }, (_, id) => ({ id, name: "Bot " + (id + 1), online: true, ready: true, bot: true, avatar: id }));

async function mountDemo(parent: HTMLElement, id: RoomView["game"]): Promise<Renderer> {
  if (id === "zombie" || id === "animal-kitchen" || id === "symbol-survival") {
    const canvas = document.createElement("canvas");
    canvas.width = 1600;
    canvas.height = 900;
    parent.append(canvas);
    if (id === "zombie") return (await import("../../games/zombie-survival/render")).arena(canvas);
    if (id === "animal-kitchen") {
      const { renderKitchen } = await import("../../games/animal-kitchen/render");
      const ctx = canvas.getContext("2d")!;
      return { snapshot(w: World) { renderKitchen(ctx, 1600, 900, w.kitchen!.map, 4, w); }, destroy() {} };
    }
    const paint = (await import("../../games/symbol-survival/render")).makePainter(canvas);
    return { snapshot(w: World) { paint(w, w.t); }, destroy() {} };
  }
  return (await loadRenderer(id, () => {}))(parent);
}

function ArcadeDemo({ id }: { id: RoomView["game"] }) {
  const target = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const parent = target.current!;
    const surface = document.createElement("div");
    surface.className = "demo-surface";
    parent.append(surface);
    let active = true, timer: ReturnType<typeof setInterval> | undefined, release: (() => void) | undefined;
    const game = games[id];
    let round = 0;
    function start() {
      const w = newWorld(seats, maps[0], 640 + round, game);
      w.roundKey = ++round;
      return w;
    }
    let w = start(), brains = seats.map(p => createBrain(101 + p.id * 56));
    void mountDemo(surface, id).then(renderer => {
      if (!active) { renderer.destroy(); return; }
      release = () => renderer.destroy();
      const update = () => {
        if (document.hidden) return;
        for (let i = 0; i < 3; i++) {
          if (w.zombie) zombieAdvance(w);
          tick(w, game, new Map(w.players.map(p => [p.id, botInput(id, w, p, brains[p.id])])));
          if (w.done || w.t > 24) { w = start(); brains = seats.map(p => createBrain(101 + p.id * 56)); }
        }
        if (w.territory) renderer.tilePacket?.({
          roundKey: w.roundKey!, revision: w.territory.revision, from: 0, full: true, tiles: w.territory.tiles,
        });
        renderer.snapshot(w);
      };
      timer = setInterval(update, 50);
      update();
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; clearInterval(timer); release?.(); surface.remove(); };
  }, [id]);
  return <div ref={target} className="game-demo-video" aria-label="Bot đang chơi thử">{failed && <p>Không tải được bản chơi thử.</p>}</div>;
}

function CardsDemo({ settings }: { settings: NonNullable<RoomView["cardSettings"]> }) {
  const [state, setState] = useState<PublicCards>();
  const config = JSON.stringify(settings);
  useEffect(() => {
    const settings: NonNullable<RoomView["cardSettings"]> = JSON.parse(config);
    const ids = [0, 1, 2, 3];
    let table = nextCards(settings, ids);
    if (table) setState(publicCards(table));
    const timer = setInterval(() => {
      if (document.hidden) return;
      if (!table || publicCards(table).done) table = nextCards(settings, ids);
      else playCardBotTurn(table);
      if (table) setState(publicCards(table));
    }, 1100);
    return () => clearInterval(timer);
  }, [config]);
  const board = state?.tan ? state.tan.slots.flatMap(slot => slot.defense === null ? [slot.card] : [slot.card, slot.defense]) : state?.board;
  return <div className="game-demo-table" aria-label="Bot đang đánh bài thử">
    <div className="demo-card-bots">{state?.players.map(p => <span key={p.id} data-turn={p.id === state.actor}>Bot {p.id + 1} · {p.stack ?? p.count}</span>)}</div>
    <div className="demo-cards">{board?.map((card, i) => <b key={i}>{cardLabel(card)}</b>)}</div>
    <p>{state?.history.at(-1) ? "Bot " + (state.history.at(-1)!.id + 1) + " · " + state.history.at(-1)!.label : "Đang chia bài…"}</p>
  </div>;
}

export default function GameDemo({ room }: { room: RoomView }) {
  const [expanded, setExpanded] = useState(false);
  const [selected, setSelected] = useState(0);
  const controls = pads[room.cardSettings?.game ?? room.game] ?? [["Joystick", "Di chuyển"], ["HÀNH ĐỘNG", "Dùng kỹ năng"]];
  const current = controls[Math.min(selected, controls.length - 1)];
  const leftCount = controls[0][0] === "◀" ? 2 : 1;
  const key = ([label]: [string, string], i: number) => <button key={label} type="button"
    data-stick={label === "Joystick"} aria-pressed={selected === i} onClick={() => setSelected(i)}>{label}</button>;
  return <section className="game-demo" aria-label="Hướng dẫn trực quan">
    <h2>Bot chơi thử</h2>
    {room.cardSettings ? <CardsDemo settings={room.cardSettings} /> : room.game === "bird-count" ?
      <Suspense fallback={<p>Đang mở sân 3D…</p>}><BirdDemo /></Suspense> :
      <ArcadeDemo key={room.game} id={room.game} />}
    <button type="button" className="secondary" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Ẩn tay cầm" : "Xem trước tay cầm"}
    </button>
    {expanded && <div className="demo-pad" aria-label="Tay cầm xem trước">
      <div className="demo-pad-keys">
        <div>{controls.slice(0, leftCount).map(key)}</div>
        <div>{controls.slice(leftCount).map((item, i) => key(item, i + leftCount))}</div>
      </div>
      <p className="demo-pad-tip"><b>{current[0]}</b> · {current[1]}</p>
    </div>}
  </section>;
}
