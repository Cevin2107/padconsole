import { ArenaAtmosphere } from "../../packages/shared/arena-atmosphere";
import { Joystick, useJoystick } from "../../packages/shared/joystick";
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { sound, effect } from "../../packages/shared/audio";
import { Avatar } from "../../packages/shared/chrome";
import { sendControllerInput, socket } from "../../packages/shared/client";
import { useControllerInput } from "../../packages/shared/controller-input";
import { colors, neutral, type Input, type RoomView, type World } from "../../packages/shared/model";
import { ingredients, kitchenById, modes, recipes, type KitchenMode, type Recipe } from "./config";
import { itemName, type Item, type KitchenHud } from "./index";
import { dishArt, foodArt, itemArt, renderKitchen } from "./render";
import "./style.css";

type Command = (name: string, value?: unknown) => void;
const clock = (seconds: number) => Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");

function Illustration({ recipe, item, ingredient }: { recipe?: Recipe; item?: Item; ingredient?: keyof typeof ingredients }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, 120, 72);
    c.save();
    c.scale(2, 2);
    if (recipe) dishArt(c, recipe, 30, 22);
    else if (item) itemArt(c, item, 30, 23);
    else if (ingredient) foodArt(c, ingredient, 30, 20);
    c.restore();
  }, [recipe, item, ingredient]);
  return <canvas className="kitchen-illustration" aria-hidden="true" ref={ref} width={120} height={72} />;
}

export function KitchenPreview({ map, count = 6 }: { map?: string; count?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) renderKitchen(c, 640, 306, kitchenById(map).id, count, undefined, undefined, 1, true);
  }, [map, count]);
  return <canvas className="kitchen-preview" ref={ref} width={640} height={306} role="img" aria-label={"Sơ đồ " + kitchenById(map).title} />;
}

function RecipeCard({
  id,
  time,
  seconds,
}: {
  id: Recipe;
  time?: number;
  seconds?: number;
}) {
  const recipe = recipes[id];
  return (
    <article
      className="kitchen-ticket"
      data-urgent={time !== undefined && time < 0.19}
    >
      {time !== undefined && (
        <div className="kitchen-ticket-track">
          <i
            style={{
              width: time * 100 + "%",
              background:
                time < 0.19 ? "#c64838" : time < 0.44 ? "#bd7c22" : "#3a8256",
            }}
          />
        </div>
      )}
      {seconds !== undefined && (
        <small className="kitchen-ticket-clock">{seconds} giây</small>
      )}
      <Illustration recipe={id} />
      <div className="kitchen-ticket-title">
        <strong>{recipe.name}</strong>
        <span>+{recipe.points}</span>
      </div>
      <div className="kitchen-ticket-steps">
        {recipe.steps.map((step) => (
          <div key={step.ingredient}>
            <Illustration ingredient={step.ingredient} />
            <span>{ingredients[step.ingredient].name}</span>
            <small>{step.stage === "cut" ? "Thái" : "Thái → Nấu"}</small>
          </div>
        ))}
      </div>
    </article>
  );
}

export function KitchenModePicker({ room, command }: { room: RoomView; command: Command }) {
  const selection = room.kitchenMode ?? "coop";
  const count = room.seats.length;
  return <div className="kitchen-mode-picker" aria-label="Chế độ chơi">
    {(Object.keys(modes) as KitchenMode[]).map(mode => <button key={mode} aria-pressed={selection === mode}
      disabled={mode === "battle" && (count < 4 || count % 2 !== 0)} onClick={() => command("kitchenMode", mode)}>
      {modes[mode]}
      <small>{{ coop: "Chung đơn, chung điểm", battle: "Hai bếp · 4–12 người chẵn", endless: "Dừng khi lỡ 5 đơn", chaos: "Đợt khách dồn dập" }[mode]}</small>
    </button>)}
  </div>;
}

export function KitchenBrief({ room, command }: { room: RoomView; command: Command }) {
  const kitchen = kitchenById(room.kitchenMap);
  return <section className="kitchen-brief">
    <header><p>Animal Kitchen · {modes[room.kitchenMode ?? "coop"]}</p><h1>{kitchen.title}</h1></header>
    <div className="kitchen-brief-content">
      <div><KitchenPreview map={kitchen.id} count={room.kitchenMode === "battle" ? room.seats.length / 2 : room.seats.length} />
        <ol className="kitchen-route"><li>Lấy nguyên liệu</li><li>Giữ LÀM để thái</li><li>Nấu nếu cần</li><li>Bày đĩa</li><li>Ra món</li></ol>
        <p>Đĩa quay về trạm trả đĩa. Rửa sạch để dùng tiếp.</p>
      </div>
      <div className="kitchen-menu"><h2>Thực đơn</h2>{kitchen.menu.map(id => <RecipeCard key={id} id={id} />)}</div>
    </div>
    <div className="kitchen-result-actions"><button className="primary" onClick={() => command("kitchenCook")}>Vào bếp</button><button onClick={() => command("kitchenPractice")}>Tập nấu không tính điểm</button></div>
  </section>;
}

export function KitchenParty({
  room,
  command,
}: {
  room: RoomView;
  command: Command;
}) {
  const [world, setWorld] = useState<World>();
  const [go, setGo] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<{ before?: World; now?: World; received: number }>({
    received: 0,
  });
  const map = kitchenById(room.kitchenMap);
  useEffect(() => {
    frames.current = { received: 0 };
    setWorld(undefined);
    function update(w: World) {
      if (!w.kitchen || w.roundKey !== room.roundKey) return;
      frames.current = {
        before: frames.current.now,
        now: w,
        received: performance.now(),
      };
      setWorld(w);
    }
    socket.on("world", update);
    return () => {
      socket.off("world", update);
    };
  }, [room.roundKey]);
  useEffect(() => {
    const element = canvas.current;
    const c = element?.getContext("2d", { alpha: false });
    if (!element || !c) return;
    let handle: number;
    function draw() {
      if (!element || !c) return;
      const { now, before, received } = frames.current;
      const rect = element.getBoundingClientRect();
      const ratio = Math.min(1.5, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      if (element.width !== width || element.height !== height) {
        element.width = width;
        element.height = height;
      }
      renderKitchen(
        c,
        width,
        height,
        map.id,
        room.seats.length,
        now,
        before,
        Math.min(1, (performance.now() - received) / 34),
      );
      handle = requestAnimationFrame(draw);
    }
    handle = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(handle);
  }, [map.id, room.seats.length]);
  const practice = !!room.kitchenPractice;
  const mode = practice ? "coop" : (room.kitchenMode ?? "coop");
  const time =
    practice || mode === "endless"
      ? Math.floor(world?.t ?? 0)
      : Math.max(0, Math.ceil((world?.limit ?? 300) - (world?.t ?? 0)));
  const urgent = !practice && mode !== "endless" && time <= 30;
  const state = world?.kitchen;
  const cue = state?.kitchens
    .map((kitchen) => kitchen.notice?.at ?? -1)
    .join(",");
  const lastChop = state && Math.max(-1, ...Object.values(state.chefs)
    .filter(chef => chef.feedback?.text === "Đã thái xong")
    .map(chef => chef.feedback!.at));
  const heardChop = useRef(-1);
  useEffect(() => {
    heardChop.current = -1;
  }, [room.roundKey]);
  useEffect(() => {
    if (lastChop === undefined || lastChop <= heardChop.current) return;
    heardChop.current = lastChop;
    if (!room.paused) sound("slash");
  }, [lastChop, room.paused]);
  useEffect(() => {
    if (urgent && time > 0 && time <= 10 && !room.paused)
      effect(time <= 3 ? 740 : 510);
  }, [time, urgent, room.paused]);
  useEffect(() => {
    const notice = frames.current.now?.kitchen?.kitchens
      .map((kitchen) => kitchen.notice)
      .filter((n) => n !== undefined)
      .sort((a, b) => b.at - a.at)[0];
    if (notice) sound(notice.kind === "good" ? "kitchen" : "failure");
  }, [cue]);
  useEffect(() => {
    if (room.phase === "PLAYING") {
      setGo(true);
      const timeout = setTimeout(() => setGo(false), 700);
      return () => clearTimeout(timeout);
    }
  }, [room.phase, room.count]);
  return (
    <main className="kitchen-stage" data-urgent={urgent} data-theme={map.id} data-mode={mode}>
      <header className="kitchen-orders">
        {(state?.kitchens ?? [undefined]).map((kitchen, index) => (
          <div className="kitchen-order-lane" key={index}>
            <div className="kitchen-lane-title">
              <div>
                <small>{practice ? "Tập nấu" : "Đơn món"}</small>
                <strong>
                  {mode === "battle" ? "Bếp " + (index + 1) : map.title}
                </strong>
              </div>
              <span>{kitchen?.orders.length ?? 0} đơn đang chờ</span>
            </div>
            <div className="kitchen-tickets">
              {kitchen?.orders.map((order) => {
                const left = Math.max(0, order.due - (world?.t ?? 0));
                return (
                  <RecipeCard
                    id={order.recipe}
                    key={order.id}
                    time={left / order.life}
                    seconds={Math.ceil(left)}
                  />
                );
              })}
            </div>
          </div>
        ))}
      </header>
      <div className="kitchen-floor">
        <canvas ref={canvas} aria-label="Căn bếp và các đầu bếp" role="img" />
        <ArenaAtmosphere game="animal-kitchen" paused={room.paused} />
        <div className="kitchen-notice-row">
          {state?.kitchens.map((kitchen, i) => (
            <div key={i}>
              {kitchen.notice && (world?.t ?? 0) - kitchen.notice.at < 3 && (
                <strong key={kitchen.notice.at} data-kind={kitchen.notice.kind}>
                  {kitchen.notice.text}
                </strong>
              )}
            </div>
          ))}
        </div>
      </div>
      <footer className="kitchen-scorebar">
        <div>
          <small>{mode === "battle" ? "Điểm hai bếp" : "Điểm đội"}</small>
          <b>{state?.kitchens.map((k) => k.stats.score).join(" : ") ?? 0}</b>
          {mode === "endless" ? (
            <span>Lỡ {state?.kitchens[0].stats.missed ?? 0}/5 đơn</span>
          ) : (
            mode !== "battle" && (
              <span>Combo ×{state?.kitchens[0].stats.combo ?? 0}</span>
            )
          )}
          <span className="kitchen-served">
            {state?.kitchens.reduce(
              (sum, kitchen) => sum + kitchen.stats.served,
              0,
            ) ?? 0}{" "}
            món đã ra
          </span>
        </div>
        <div>
          <small>
            {practice || mode === "endless" ? "Đã chơi" : "Còn lại"}
          </small>
          <b>{clock(time)}</b>
          {practice && (
            <button onClick={() => command("kitchenExitPractice")}>
              Kết thúc tập
            </button>
          )}
        </div>
      </footer>
      {!room.paused &&
        (room.phase === "COUNTDOWN" || room.phase === "TIME_UP" || go) && (
          <div className="kitchen-stage-overlay">
            <strong>
              {room.phase === "TIME_UP"
                ? mode === "endless"
                  ? "Hết lượt"
                  : "Hết giờ!"
                : room.phase === "COUNTDOWN"
                  ? room.count
                  : "Vào bếp!"}
            </strong>
          </div>
        )}
    </main>
  );
}

export function KitchenPad({ hud }: { hud?: KitchenHud }) {
  const input = useRef<Input>(neutral());
  const held = useRef(new Map<string, number>());
  const [pressed, setPressed] = useState<string[]>([]);
  const send = () => {
    if (socket.connected)
      sendControllerInput({
        ...input.current,
      });
  };
  const joystick = useJoystick((x, y, edge) => {
    input.current.x = x;
    input.current.y = y;
    if (edge) send();
  });
  useControllerInput(
    send,
    () => {
      joystick.reset();
      held.current.clear();
      input.current = neutral();
      setPressed([]);
      send();
    },
    67,
  );
  const cue = hud?.feedback?.at;
  useEffect(() => {
    if (cue !== undefined)
      navigator.vibrate?.(hud?.feedback?.kind === "warn" ? [24, 34, 24] : 18);
  }, [cue, hud?.feedback?.kind]);
  function button(
    key: "action" | "kitchenWork" | "drift" | "sprint",
    label: string,
    title: string,
  ) {
    const set = (event: PointerEvent<HTMLButtonElement>, down: boolean) => {
      event.preventDefault();
      if (down) {
        if (held.current.has(key)) return;
        held.current.set(key, event.pointerId);
        event.currentTarget.setPointerCapture(event.pointerId);
      } else {
        if (held.current.get(key) !== event.pointerId) return;
        held.current.delete(key);
      }
      input.current[key] = down;
      setPressed([...held.current.keys()]);
      send();
    };
    return (
      <button
        type="button"
        data-key={key}
        data-pressed={pressed.includes(key)}
        aria-label={title}
        style={
          key === "sprint"
            ? ({
                "--cool": Math.min(1, (hud?.cool ?? 0) / 1.5),
              } as CSSProperties)
            : undefined
        }
        onPointerDown={(e) => set(e, true)}
        onPointerUp={(e) => set(e, false)}
        onPointerCancel={(e) => set(e, false)}
        onLostPointerCapture={(e) => set(e, false)}
        onKeyDown={(e) => {
          if ((e.key === " " || e.key === "Enter") && !e.repeat) {
            e.preventDefault();
            input.current[key] = true;
            send();
          }
        }}
        onKeyUp={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault();
            input.current[key] = false;
            send();
          }
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <div className="kitchen-pad joystick-split">
      <Joystick {...joystick.props} />
      <div className="kitchen-control-panel">
        <div className="kitchen-hand">
          <div className="kitchen-hand-stats">
            <b>{hud?.score ?? 0} điểm</b>
            <b>{clock(hud?.time ?? 300)}</b>
          </div>
          <div className="kitchen-held-item">
            <Illustration item={hud?.item} />
            <strong title={itemName(hud?.item)}>{itemName(hud?.item)}</strong>
          </div>
          {hud?.station ? (
            <div className="kitchen-readout" data-tone={hud.station.tone}>
              <b>{hud.station.label}</b>
              <progress
                max={1}
                value={Math.max(0, Math.min(1, hud.station.progress))}
                aria-label={hud.station.label}
              />
            </div>
          ) : (
            <small>{hud?.hint ?? "Hướng về một trạm"}</small>
          )}
          {hud?.feedback && (
            <span
              className="kitchen-pad-feedback"
              data-kind={hud.feedback.kind}
              key={hud.feedback.at}
            >
              {hud.feedback.text}
            </span>
          )}
        </div>
        <div className="kitchen-buttons">
          {button("drift", "NÉM", "Ném nguyên liệu")}
          {button("sprint", "LƯỚT", "Lướt nhanh")}
          {button(
            "kitchenWork",
            hud?.station?.action ?? "LÀM",
            "Giữ để thái, rửa hoặc dập lửa",
          )}
          {button("action", hud?.item ? "ĐẶT" : "NHẶT", "Nhặt hoặc đặt")}
        </div>
      </div>
    </div>
  );
}

export function KitchenResults({ room, command }: { room: RoomView; command: Command }) {
  const result = room.kitchenResult;
  if (!result) return null;
  const { teams, chefs } = result;
  const winner = teams.length === 2 ? Math.sign(teams[0].score - teams[1].score) : 0;
  const awards = ([["prep", "Tay dao cừ khôi"], ["cook", "Vua bếp nóng"], ["wash", "Người hùng rửa đĩa"], ["serve", "Ra món thần tốc"], ["fire", "Cứu tinh dập lửa"]] as const)
    .map(([key, label]) => ({ key, label, best: Math.max(0, ...Object.values(chefs).map(chef => chef[key])) })).filter(award => award.best > 0);
  return <div className="kitchen-result">
    <header><p>{kitchenById(result.map).title} · {modes[result.mode]}</p><h2>{teams.length === 2 ? winner ? "Bếp " + (winner > 0 ? 1 : 2) + " thắng!" : "Hai bếp hòa nhau" : "Bữa tiệc đã hoàn tất!"}</h2></header>
    <div className="kitchen-result-teams">{teams.map((stats, i) => <article key={i}>
      <div className="kitchen-stars" aria-label={stats.stars + " sao"}>{[1, 2, 3].map(star => <span key={star} data-earned={star <= stats.stars} style={{ "--delay": (star * 140) + "ms" } as CSSProperties}>★</span>)}</div>
      <strong>{stats.score} điểm</strong>{teams.length > 1 && <b>Bếp {i + 1}</b>}
      <dl><div><dt>Đã phục vụ</dt><dd>{stats.served}</dd></div><div><dt>Quá hạn</dt><dd>{stats.missed}</dd></div><div><dt>Tiền tip</dt><dd>{stats.tips}</dd></div><div><dt>Combo cao nhất</dt><dd>{stats.best}</dd></div></dl>
    </article>)}</div>
    {!!awards.length && <div className="kitchen-awards">{awards.map(({ key, label, best }) => <div key={key}><b>{label}</b><span>
      {room.seats.filter(seat => chefs[seat.id]?.[key] === best).map(seat => <span key={seat.id} style={{ color: colors[seat.id] }}><Avatar id={seat.avatar ?? seat.id} />{seat.name}</span>)}
    </span></div>)}</div>}
    {room.phase === "FINAL_RESULT" && room.queue.length === 1 && <div className="kitchen-result-actions">
      <button onClick={() => command("kitchenChange")}>Đổi bếp</button>
      <button onClick={() => command("rematch")}>Đổi chế độ</button>
    </div>}
  </div>;
}
