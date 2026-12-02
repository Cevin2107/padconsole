import { useEffect, useRef } from "react";
import { Avatar } from "../../packages/shared/chrome";
import { sendControllerInput, socket } from "../../packages/shared/client";
import { Joystick, useJoystick } from "../../packages/shared/joystick";
import { useControllerInput } from "../../packages/shared/controller-input";
import { neutral, type Input, type RoomView, type World } from "../../packages/shared/model";
import { giftVenue } from "./maps";
import { paintVenue } from "./art";
import { powerLooks, supplyTimes } from "./index";
import type { GiftHud } from "./index";
import "./style.css";

const clock = (s: number) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
export function GiftPreview({ map = "christmas" }: { map?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext("2d");
    if (ctx) {
      ctx.setTransform(1 / 4, 0, 0, 1 / 4, 0, 0);
      paintVenue(ctx, map);
    }
  }, [map]);
  return <canvas ref={ref} className="gift-preview" width={480} height={270} aria-label={giftVenue(map).title} />;
}
export function GiftParty({ room, world }: { room: RoomView; world?: World }) {
  const time = world ? Math.max(0, Math.ceil(world.limit - world.t)) : 120;
  const supply = world?.gift?.supply;
  const preparing = supply?.beacons.length ? Math.max(1, Math.ceil(supply.arrives - world!.t)) : 0;
  const players = [...(world?.players ?? [])].sort((a, b) => b.score - a.score || world!.gift!.runners[b.id].stock.length - world!.gift!.runners[a.id].stock.length);
  return <div className="gift-hud">
    <header><b>Gift Thief</b><small>{giftVenue(room.giftMap).title}</small></header>
    <strong className="gift-clock" data-rush={time <= 30}>{clock(time)}</strong>
    {time >= 28 && time <= 30 && <div className="gift-rush">FINAL RUSH!</div>}
    {room.phase === "GIFT_INTRO" && <div className="gift-rush">Tìm căn cứ có tên bạn!</div>}
    {preparing > 0 && <div className="gift-wave">Tiếp tế sau <b>{preparing} giây</b></div>}
    {supply && !preparing && world && supply.wave > 0 && world.t - supplyTimes[supply.wave - 1] < 1.8 && <div className="gift-wave">Tiếp tế đợt {supply.wave} đã đến</div>}
    <div className="gift-ranking">{players.map((p, i) => <span key={p.id}><Avatar id={p.avatar ?? p.id} />{i === 0 && p.score > 0 ? "♛ " : ""}{p.name}<b>{p.score}</b></span>)}</div>
  </div>;
}
export function GiftPad({ hud }: { hud?: GiftHud }) {
  const input = useRef<Input>(neutral());
  const send = () => { if (socket.connected) sendControllerInput(input.current); };
  const edge = () => { if (socket.connected) sendControllerInput(input.current, true); };
  const joystick = useJoystick((x, y, instant) => { Object.assign(input.current, { x, y }); if (instant) edge(); });
  useControllerInput(send, () => { input.current = neutral(); joystick.reset(); edge(); });
  const alert = !!hud?.alert;
  useEffect(() => { if (alert) navigator.vibrate?.([35, 45, 35]); }, [alert]);
  const keys = [
    { key: "action", label: "NHẶT / THẢ", sub: "Quà", disabled: false },
    { key: "drift", label: "ĐẤM", sub: hud?.punch ? hud.punch.toFixed(1) + " giây" : "Sẵn sàng", disabled: !!hud?.punch },
    { key: "sprint", label: "DASH", sub: hud?.dash ? hud.dash.toFixed(1) + " giây" : "Sẵn sàng", disabled: !!hud?.dash },
    { key: "giftItem", label: "VẬT PHẨM", sub: hud?.item ? powerLooks[hud.item].name : "Trống", disabled: !hud?.item },
  ] as const;
  return <div className="gift-pad" data-alert={alert}>
    <div className="gift-phone-stats"><b>{hud?.score ?? 0} điểm</b><span>Hạng {hud?.place ?? "–"}</span><span>{hud?.carrying ?? 0} hộp · {hud?.value ?? 0}{hud?.mystery ? "+?" : ""} điểm mang theo</span><strong>{clock(hud?.time ?? 120)}</strong></div>
    {alert ? <div className="gift-warning" role="status">QUÀ ĐANG BỊ CƯỚP!</div> : !!hud?.supply && <div className="gift-warning gift-supply-phone">Tiếp tế sau {hud.supply} giây</div>}
    <div className="pad-split joystick-split">
      <Joystick {...joystick.props} />
      <div className="gift-actions">{keys.map(({ key, label, sub, disabled }) => {
        const release = () => { if (input.current[key]) { input.current[key] = false; edge(); } };
        return <button key={key} type="button" data-action={key} aria-disabled={disabled}
          onPointerDown={e => { if (disabled || input.current[key]) return; e.currentTarget.setPointerCapture(e.pointerId); input.current[key] = true; edge(); }}
          onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
          <b>{label}</b><small>{sub}</small>
        </button>;
      })}</div>
    </div>
  </div>;
}
export function GiftResults({ room }: { room: RoomView }) {
  const result = room.giftResult ?? [];
  const titles = [["Vua Quà Tặng", "score"], ["Siêu Trộm", "stolen"], ["Nhà Sưu Tầm", "collected"], ["Chuyên Gia Quậy", "drops"], ["Lội Ngược Dòng", "comeback"]] as const;
  return <div className="gift-results">
    <div className="gift-podium">{result.slice(0, 3).map(p => {
      const seat = room.seats.find(s => s.id === p.id);
      return <article key={p.id}><Avatar id={seat?.avatar ?? p.id} /><strong>#{p.place} {seat?.name}</strong><span>{p.score} điểm · {p.boxes} hộp</span></article>;
    })}</div>
    <ol>{result.map(p => <li key={p.id}>#{p.place} · {room.seats.find(s => s.id === p.id)?.name} · {p.score} điểm</li>)}</ol>
    <div className="gift-awards">{titles.map(([label, key]) => {
      const top = [...result].sort((a, b) => b[key] - a[key])[0];
      return top && top[key] > 0 && <span key={key}><b>{label}</b>{room.seats.find(s => s.id === top.id)?.name}</span>;
    })}</div>
    <button className="secondary" onClick={() => socket.emit("command", "giftChange")}>Đổi bản đồ</button>
  </div>;
}

