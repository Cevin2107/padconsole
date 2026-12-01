import { cardCatalog } from "./catalog";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from "react";
import { socket } from "../shared/client";
import { Avatar } from "../shared/chrome";
import type { RoomView } from "../shared/model";
import { effect } from "../shared/audio";
import { cardLabel, rank, suit, ranks, type Card } from "./deck";
import {
  type CardAction,
  type CardSettings,
  type PrivateCards,
  type PublicCards,
} from "./protocol";
import { canDefend } from "./tan";
import {
  classifyCombination,
  compareCards,
  compareCombination,
} from "./tien-len";
import "./style.css";

const instant = {
  fourTwos: "Tứ quý 2",
  sixPairs: "Sáu đôi",
  sixConsecutivePairs: "Sáu đôi thông",
  fiveConsecutivePairs: "Năm đôi thông",
  dragon: "Sảnh rồng 3–A",
} as const;
const names = {
  single: "Bài lẻ",
  pair: "Đôi",
  triple: "Sám cô",
  quad: "Tứ quý",
  straight: "Sảnh",
  pairRun: "Đôi thông",
};

const gameSuits: Record<CardSettings["game"], string> = {
  "poker-holdem": "♠",
  "tien-len-south": "♥",
  "tien-len-north": "♦",
  "vietnamese-tan": "♣",
};

export function CardFan({ game }: { game: CardSettings["game"] }) {
  return (
    <span className="card-fan" aria-hidden="true">
      <span>♣</span>
      <span>♦</span>
      <span>{gameSuits[game]}</span>
    </span>
  );
}

export function CardSetup({
  room,
  gameId,
}: {
  room: RoomView;
  gameId: CardSettings["game"];
}) {
  const [settings, setSettings] = useState<CardSettings>({
    game: gameId,
    rounds: 3,
    timer: 30,
    reverse: gameId === "vietnamese-tan",
    hints: true,
    animated: true,
    sound: true,
    chips: 1000,
    blind: 5,
    bigBlind: 10,
    show: false,
    instant: [],
    finishEarly: gameId === "tien-len-north",
    countCards: false,
    penaltyTwo: 0,
    penaltyShutout: 0,
    penaltyQuad: 0,
    bonusThree: 0,
    penaltyPass: 0,
    chopTriplePairs: true,
    chopQuad: true,
    chopFourPairs: true,
    noFinalTwo: false,
    crossColorTwos: false,
    quadCutsPair: false,
    looseTriples: false,
    outOfTurnFourPairs: false,
    limit: 8,
    multiple: false,
    addOnTake: false,
  });
  const game = cardCatalog[settings.game];
  const poker = settings.game === "poker-holdem",
    tan = settings.game === "vietnamese-tan",
    north = settings.game === "tien-len-north";
  const blocked = room.seats.length > game.max;
  const toggle = (
    key: {
      [K in keyof CardSettings]: CardSettings[K] extends boolean ? K : never;
    }[keyof CardSettings],
    label: string,
    flip = false,
  ) => (
    <label className="card-toggle">
      <input
        type="checkbox"
        checked={settings[key] !== flip}
        onChange={(e) =>
          setSettings({ ...settings, [key]: e.target.checked !== flip })
        }
      />
      {label}
    </label>
  );
  return (
    <section className="card-setup" data-game={gameId}>
      <header className="card-setup-hero">
        <CardFan game={gameId} />
        <div>
          <h2>{game.title}</h2>
          <p>{game.hint}</p>
        </div>
      </header>
      <div className="card-settings">
        <label>
          Số ván
          <input
            type="number"
            min={1}
            max={20}
            value={settings.rounds}
            onChange={(e) =>
              setSettings({ ...settings, rounds: +e.target.value })
            }
          />
        </label>
        <label>
          Thời gian suy nghĩ
          <select
            value={settings.timer}
            onChange={(e) =>
              setSettings({
                ...settings,
                timer: +e.target.value as CardSettings["timer"],
              })
            }
          >
            {[0, 15, 30, 60].map((n) => (
              <option key={n} value={n}>
                {n ? n + " giây" : "Không giới hạn"}
              </option>
            ))}
          </select>
        </label>
        {poker && (
          <>
            <label>
              Chip ban đầu
              <input
                type="number"
                min={10}
                max={100000}
                value={settings.chips}
                onChange={(e) =>
                  setSettings({ ...settings, chips: +e.target.value })
                }
              />
            </label>
            <label>
              Small blind
              <input
                type="number"
                min={1}
                max={1000}
                value={settings.blind}
                onChange={(e) =>
                  setSettings({ ...settings, blind: +e.target.value })
                }
              />
            </label>
            <label>
              Big blind
              <input
                type="number"
                min={2}
                max={2000}
                value={settings.bigBlind}
                onChange={(e) =>
                  setSettings({ ...settings, bigBlind: +e.target.value })
                }
              />
            </label>
          </>
        )}
        {tan && (
          <label>
            Giới hạn tấn
            <select
              value={settings.limit}
              onChange={(e) =>
                setSettings({
                  ...settings,
                  limit: +e.target.value as CardSettings["limit"],
                })
              }
            >
              <option value={6}>6 lá</option>
              <option value={8}>8 lá</option>
              <option value={0}>Theo bài của người đỡ</option>
            </select>
          </label>
        )}
      </div>
      <div className="card-settings">
        {toggle("reverse", "Ngược chiều kim đồng hồ")}
        {toggle("hints", "Gợi ý")}
        {toggle("animated", "Hiệu ứng")}
        {poker && toggle("show", "Công bố bài của người dự Showdown")}
        {tan && (
          <>
            {toggle("multiple", "Mở tấn nhiều lá cùng số")}
            {toggle("addOnTake", "Tấn bồi khi ôm")}
          </>
        )}
        {!tan && !poker && (
          <>
            {toggle("finishEarly", "Kết thúc khi có người về nhất")}
            {north ? (
              <>
                {toggle(
                  "noFinalTwo",
                  "Cấm chặn để chốt bằng heo (vẫn được mở vòng)",
                )}
                {toggle("quadCutsPair", "Tứ quý chặt đôi 2")}
                {toggle("crossColorTwos", "Đôi 2 chặn khác màu")}
                {toggle("looseTriples", "Sám cô không cần trùng tập hợp chất")}
              </>
            ) : (
              <>
                {toggle("chopTriplePairs", "Ba đôi thông chặt một heo")}
                {toggle("chopQuad", "Tứ quý chặt heo và ba đôi thông")}
                {toggle("chopFourPairs", "Bốn đôi thông chặt hàng")}
                {toggle("outOfTurnFourPairs", "Bốn đôi thông chặt ngoài lượt")}
              </>
            )}
            {toggle("countCards", "Đếm bài còn lại khi có người về nhất")}
            {(
              [
                ["penaltyTwo", "Thối heo (điểm mỗi lá)"],
                ["penaltyShutout", "Cóng (điểm)"],
                ["penaltyQuad", "Thối tứ quý (điểm mỗi bộ)"],
                ["bonusThree", "Kết 3 bích (điểm mỗi đối thủ)"],
                [
                  "penaltyPass",
                  "Đền bài (điểm khi bỏ lượt ngay trước nước về nhất trong cùng vòng)",
                ],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={settings[key]}
                  onChange={(e) =>
                    setSettings({ ...settings, [key]: +e.target.value })
                  }
                />
              </label>
            ))}
            {Object.entries(instant).map(([rule, label]) => (
              <label className="card-toggle" key={rule}>
                <input
                  type="checkbox"
                  checked={settings.instant.includes(
                    rule as keyof typeof instant,
                  )}
                  onChange={(e) =>
                    setSettings({
                      ...settings,
                      instant: e.target.checked
                        ? [...settings.instant, rule as keyof typeof instant]
                        : settings.instant.filter((v) => v !== rule),
                    })
                  }
                />
                Tới trắng · {label}
              </label>
            ))}
          </>
        )}
      </div>
      {blocked && (
        <p role="status">
          Bàn này có tối đa {game.max} ghế, tính cả người chơi và bot.
        </p>
      )}
      <button
        className="primary"
        disabled={blocked}
        onClick={() => socket.emit("command", "cardConfigure", settings)}
      >
        Mở bàn bài
      </button>
    </section>
  );
}

function Face({ card }: { card: Card }) {
  return (
    <span
      className="playing-card"
      data-red={suit(card) >= 2}
      aria-label={cardLabel(card)}
    >
      <small>{ranks[rank(card) - 2]}</small>
      <strong>{cardLabel(card).slice(-1)}</strong>
    </span>
  );
}

function Clock({ deadline }: { deadline: number }) {
  const [time, setTime] = useState(Date.now);
  useEffect(() => {
    setTime(Date.now());
    if (!deadline) return;
    const timer = setInterval(() => setTime(Date.now()), 250);
    return () => clearInterval(timer);
  }, [deadline]);
  return deadline > 0 ? (
    <span className="card-clock">
      {Math.max(0, Math.ceil((deadline - time) / 1000))} giây
    </span>
  ) : null;
}
const seatName = (room: RoomView, id: number) =>
  room.seats.find((seat) => seat.id === id)?.name ?? "—";

function TableCards({
  room,
  slots,
  target,
  eligible,
  pick,
}: {
  room: RoomView;
  slots: NonNullable<PublicCards["tan"]>["slots"];
  target?: number;
  eligible?: number[];
  pick?: (id: number) => void;
}) {
  return (
    <div className="tan-slots">
      {slots.map((slot) => {
        const content = (
          <>
            <div className="tan-pair">
              <Face card={slot.card} />
              {slot.defense !== null && <Face card={slot.defense} />}
            </div>
            <small>
              {seatName(room, slot.by)} ·{" "}
              {slot.defense === null ? "Chưa đỡ" : "Đã đỡ"}
            </small>
          </>
        );
        return pick ? (
          <button
            key={slot.id}
            type="button"
            className="tan-slot"
            data-slot={slot.id}
            data-target={target === slot.id}
            data-eligible={eligible?.includes(slot.id)}
            disabled={slot.defense !== null}
            onClick={() => pick(slot.id)}
          >
            {content}
          </button>
        ) : (
          <div className="tan-slot" key={slot.id}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

export function CardTable({ room }: { room: RoomView }) {
  const settings = room.cardSettings!,
    state = room.cards;
  const result = !!state?.done;
  const resolution = state?.tan?.resolved;
  const incoming = state?.history.at(-1)?.id;
  const displaySeats = room.seats.filter((seat) =>
    state?.players.some((p) => p.id === seat.id),
  );
  const seatAngle = (id: number | undefined) =>
    (Math.PI *
      2 *
      Math.max(
        0,
        displaySeats.findIndex((seat) => seat.id === id),
      )) /
      (displaySeats.length || 1) -
    Math.PI / 2;
  const arriving = {
    "--card-x": Math.cos(seatAngle(incoming)) * 17 + "vw",
    "--card-y": Math.sin(seatAngle(incoming)) * 25 + "vh",
  } as CSSProperties;
  useEffect(() => {
    if (state?.revision) effect(390);
  }, [state?.revision]);
  return (
    <main
      className="card-table-page"
      data-game={settings.game}
      data-animated={settings.animated}
    >
      <header className="card-table-header">
        <span className="card-emblem" aria-hidden="true">
          {gameSuits[settings.game]}
        </span>
        <div>
          <small>PARTY ARENA · {room.code}</small>
          <h1>{cardCatalog[settings.game].title}</h1>
        </div>
        <p>
          Ván {room.round}/{room.rounds} ·{" "}
          {settings.reverse ? "↺ Ngược chiều" : "↻ Thuận chiều"}
        </p>
      </header>
      {result && state && (
        <section className="card-scoreboard" aria-label="Kết quả ván bài">
          <header>
            <h2>{state.phase}</h2>
            {state.poker && state.board.length > 0 && (
              <div className="public-cards" aria-label="Bài chung">
                {state.board.map((card) => (
                  <Face key={card} card={card} />
                ))}
              </div>
            )}
          </header>
          <div className="card-results">
            {[...state.players]
              .sort((a, b) => (room.match[b.id] ?? 0) - (room.match[a.id] ?? 0))
              .map((p) => (
                <div
                  className="card-result-player"
                  key={p.id}
                  data-winner={!!p.won || p.place === 1}
                >
                  <Avatar
                    id={
                      room.seats.find((seat) => seat.id === p.id)?.avatar ??
                      p.id
                    }
                  />
                  <div className="card-result-identity">
                    <b>{seatName(room, p.id)}</b>
                    <small>
                      {[
                        p.place && "Hạng " + p.place,
                        p.handName,
                        p.won && "+" + p.won + " chip",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <strong>
                    {room.match[p.id] ?? 0}
                    <small>{state.poker ? "chip" : "điểm"}</small>
                  </strong>
                  {p.shown && (
                    <span className="shown-cards">
                      {p.shown.map((card) => (
                        <mark key={card} data-best={p.best?.includes(card)}>
                          {cardLabel(card)}
                        </mark>
                      ))}
                    </span>
                  )}
                </div>
              ))}
            {state.results?.map((entry, i) => (
              <div key={i}>
                {seatName(room, entry.id)} · {entry.note} ·{" "}
                {entry.points > 0 ? "+" : ""}
                {entry.points}
              </div>
            ))}
          </div>
        </section>
      )}
      {!result && (
        <section className="card-table-felt" aria-label="Bàn bài chung">
          {!state ? (
            <div className="card-table-center card-deal">
              <CardFan game={settings.game} />
              <h2>Đang xáo và chia bài</h2>
            </div>
          ) : (
            <>
              {state.players.map((p) => {
                const angle = seatAngle(p.id);
                const poker = state.poker;
                const badge = poker
                  ? [
                      poker.dealer === p.id && "D",
                      poker.sb === p.id && "SB",
                      poker.bb === p.id && "BB",
                    ]
                      .filter(Boolean)
                      .join(" · ")
                  : "";
                return (
                  <article
                    className="card-seat"
                    data-turn={p.id === state.actor}
                    key={p.id}
                    style={
                      {
                        "--seat-x": 50 + 43 * Math.cos(angle) + "%",
                        "--seat-y": 50 + 42 * Math.sin(angle) + "%",
                      } as CSSProperties
                    }
                  >
                    <Avatar
                      id={
                        room.seats.find((seat) => seat.id === p.id)?.avatar ??
                        p.id
                      }
                    />
                    <div>
                      <strong>{seatName(room, p.id)}</strong>
                      {badge && <small>{badge}</small>}
                      <small>
                        {p.stack !== undefined
                          ? p.stack +
                            " chip" +
                            (p.bet ? " · Đã đặt " + p.bet : "")
                          : "Còn " + p.count + " lá"}
                        {p.folded
                          ? state.poker
                            ? " · Đã bỏ bài"
                            : " · Đã bỏ lượt"
                          : ""}
                        {p.place ? " · Hạng " + p.place : ""}
                      </small>
                      {p.id === state.actor && !room.paused && (
                        <Clock deadline={state.deadline} />
                      )}
                    </div>
                  </article>
                );
              })}
              <div className="card-table-center" style={arriving}>
                <h2>{state.phase}</h2>
                {!result && (
                  <p className="card-turn-chip">
                    Tới lượt <strong>{seatName(room, state.actor)}</strong>
                  </p>
                )}
                {state.poker && (
                  <p className="card-context">
                    {state.done
                      ? "Kết quả ván"
                      : state.board.length
                        ? "Bài chung · " + state.board.length + "/5 lá"
                        : "Vòng cược trước khi mở bài chung"}
                  </p>
                )}
                {state.tan ? (
                  <>
                    <p>
                      {seatName(room, state.tan.attacker)} tấn{" "}
                      {seatName(room, state.tan.defender)} · Chủ{" "}
                      <b>{cardLabel(state.tan.trump)}</b> · Nọc {state.tan.deck}{" "}
                      · Bỏ {state.tan.discard}
                    </p>
                    <TableCards room={room} slots={state.tan.slots} />
                    <small>
                      Đã đỡ{" "}
                      {
                        state.tan.slots.filter((slot) => slot.defense !== null)
                          .length
                      }
                      /{state.tan.slots.length} · Còn tấn tối đa{" "}
                      {state.tan.max - state.tan.slots.length} lá · Số được tấn
                      thêm{" "}
                      {state.tan.ranks.map((n) => ranks[n - 2]).join(", ") ||
                        "—"}
                    </small>
                  </>
                ) : (
                  <div className="public-cards" key={state.round}>
                    {state.board.map((card) => (
                      <Face key={card} card={card} />
                    ))}
                    {state.poker &&
                      Array.from({ length: 5 - state.board.length }, (_, i) => (
                        <span
                          className="deck-back"
                          aria-hidden="true"
                          key={"back-" + i}
                        >
                          ♠
                        </span>
                      ))}
                  </div>
                )}
                {state.poker && (
                  <p className="card-pot">
                    {state.poker.pots
                      .map(
                        (amount, i) =>
                          (i ? "Pot phụ " + i : "Pot chính") + " · " + amount,
                      )
                      .join(" / ") || "Chờ cược"}{" "}
                  </p>
                )}
              </div>
            </>
          )}
          {resolution && (
            <div
              className="bout-outcome"
              key={state!.round + resolution.bout}
              style={
                {
                  "--target-x":
                    resolution.taker === null
                      ? "19vw"
                      : Math.cos(seatAngle(resolution.taker)) * 17 + "vw",
                  "--target-y":
                    resolution.taker === null
                      ? "0px"
                      : Math.sin(seatAngle(resolution.taker)) * 25 + "vh",
                } as CSSProperties
              }
            >
              <span>
                {resolution.taker === null
                  ? "Đỡ thành công · Bỏ bài"
                  : seatName(room, resolution.taker) + " ôm bài"}{" "}
                · Bốc bù
              </span>
              {settings.animated && (
                <div className="public-cards" aria-hidden="true">
                  {resolution.cards.map((card) => (
                    <Face key={card} card={card} />
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}
      {state && (
        <ol className="card-history" aria-label="Nước đi gần nhất">
          <li className="card-history-label">Nước đi gần nhất</li>
          {state.history.slice(-4).map((item, i) => (
            <li key={i}>
              <b>{seatName(room, item.id)}</b> {item.label}
            </li>
          ))}
        </ol>
      )}
    </main>
  );
}

export function CardPhone({
  room,
  hand,
  id,
  online,
}: {
  room: RoomView;
  hand?: PrivateCards;
  id: number;
  online: boolean;
}) {
  const settings = room.cardSettings!,
    state = room.cards;
  const [selection, select] = useState<Card[]>([]),
    [target, setTarget] = useState<number>(),
    [sort, setSort] = useState("rank"),
    [error, setError] = useState(""),
    [amount, setAmount] = useState(0),
    [confirm, setConfirm] = useState<CardAction["move"]>(),
    [swipe, setSwipe] = useState(false);
  const gesture = useRef<{
    id: number;
    card: Card;
    y: number;
    revision: number;
    touched: Set<number>;
  }>(undefined);
  const turn =
    online &&
    !room.paused &&
    !!state &&
    !state.done &&
    state.actor === id &&
    hand?.round === state.round &&
    hand?.revision === state.revision;
  const tan = state?.tan,
    defense = !!tan && tan.defender === id && state?.phase === "Đang đỡ";
  const poker = settings.game === "poker-holdem";
  const synced =
    state && hand?.round === state.round && hand?.revision === state.revision;
  const options = synced ? hand?.options : undefined;
  const cards = hand && state?.round === hand.round ? [...hand.cards] : [];
  const sortRank =
    poker || tan
      ? (a: Card, b: Card) => rank(a) - rank(b) || suit(a) - suit(b)
      : compareCards;
  const counts = new Map(
    cards.map((card) => [
      rank(card),
      cards.filter((c) => rank(c) === rank(card)).length,
    ]),
  );
  cards.sort(
    (a, b) =>
      (sort === "suit"
        ? suit(a) - suit(b)
        : sort === "group"
          ? counts.get(rank(b))! - counts.get(rank(a))!
          : 0) || sortRank(a, b),
  );
  const selected = selection.filter((card) => cards.includes(card));
  const variant = settings.game === "tien-len-north" ? "north" : "south";
  let preview = "",
    outsideTurn = false;
  if (!poker && !tan && selected.length) {
    try {
      const combination = classifyCombination(selected, variant);
      preview = names[combination.kind];
      outsideTurn =
        online &&
        !!synced &&
        !state?.done &&
        !!state?.board.length &&
        variant === "south" &&
        settings.outOfTurnFourPairs &&
        selected.length === 8 &&
        combination.kind === "pairRun" &&
        compareCombination(
          combination,
          classifyCombination(state.board, variant),
          { ...settings, variant },
        );
    } catch (e) {
      preview = (e as Error).message;
    }
  }
  useEffect(() => {
    const fail = (message: string) => setError(message);
    socket.on("cardError", fail);
    return () => {
      socket.off("cardError", fail);
    };
  }, []);
  useEffect(() => {
    select([]);
    setTarget(undefined);
    setError("");
    setConfirm(undefined);
  }, [state?.round]);
  useEffect(() => {
    setAmount(options?.min ?? 0);
  }, [options?.min]);
  function send(
    move: CardAction["move"],
    chosen = selected,
    slot = target,
    revision = state?.revision,
  ) {
    if ((!turn && !(outsideTurn && move === "play")) || !state) return;
    const actionId = Array.from(
      crypto.getRandomValues(new Uint32Array(4)),
    ).join("-");
    socket.emit("cardAction", {
      round: state.round,
      revision,
      actionId,
      move,
      cards: chosen,
      target: slot,
      ...(move === "raise" ? { amount } : {}),
    });
    setError("");
    setConfirm(undefined);
  }
  const legalTargets = (card: Card) =>
    tan?.slots
      .filter(
        (slot) =>
          slot.defense === null && canDefend(slot.card, card, suit(tan.trump)),
      )
      .map((slot) => slot.id) ?? [];
  const dragged = gesture.current?.card;
  const legal =
    defense && (dragged !== undefined || selected.length === 1)
      ? legalTargets(dragged ?? selected[0])
      : [];
  function press(e: PointerEvent<HTMLButtonElement>, card: Card) {
    if (poker) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gesture.current = {
      id: e.pointerId,
      card,
      y: e.clientY,
      revision: state?.revision ?? -1,
      touched: new Set([card]),
    };
    select((all) =>
      defense
        ? all.includes(card)
          ? []
          : [card]
        : all.includes(card)
          ? all.filter((c) => c !== card)
          : [...all, card],
    );
  }
  function slide(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId || defense) return;
    const node = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-card-id]");
    if (!node) return;
    const card = Number(node.dataset.cardId);
    if (g.touched.has(card)) return;
    g.touched.add(card);
    select((all) => (all.includes(card) ? all : [...all, card]));
  }
  function release(e: PointerEvent<HTMLButtonElement>) {
    const g = gesture.current;
    if (!g || g.id !== e.pointerId) return;
    gesture.current = undefined;
    if (e.type !== "pointerup" || !turn || g.y - e.clientY < 16) return;
    const node = document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-slot]");
    if (defense && node) {
      const slot = Number(node.dataset.slot);
      if (!legalTargets(g.card).includes(slot)) {
        setError("Lá này không đỡ được mục tiêu.");
        return;
      }
      send("defend", [g.card], slot, state?.revision);
    } else if (!defense && swipe && g.y - e.clientY > 55)
      setConfirm(tan ? "attack" : "play");
  }
  const slider = options && options.canRaise && options.max >= options.min;
  const allIn =
    options &&
    (options.canRaise || (options.call > 0 && options.stack <= options.call));
  const hintCards = () => {
    if (tan) {
      const card = cards.find((card) =>
        defense
          ? legalTargets(card).length
          : !tan.slots.length || tan.ranks.includes(rank(card)),
      );
      if (card !== undefined) select([card]);
      else setError("Chưa có lá phù hợp.");
      return;
    }
    const previous = state?.board.length
      ? classifyCombination(state.board, variant)
      : undefined;
    const rules = { ...settings, variant: variant as "north" | "south" };
    for (let mask = 1; mask < 2 ** cards.length; mask++) {
      const next = cards.filter((_, i) => mask & (1 << i));
      if (hand?.opening !== undefined && !next.includes(hand.opening)) continue;
      if (
        previous &&
        next.length !== previous.cards.length &&
        ![4, 6, 8].includes(next.length)
      )
        continue;
      try {
        const combination = classifyCombination(next, variant);
        if (!previous || compareCombination(combination, previous, rules)) {
          select(next);
          return;
        }
      } catch {
        /* Not a legal combination. */
      }
    }
    setError("Không tìm thấy bộ chặn.");
  };
  return (
    <main
      className="card-phone"
      data-game={settings.game}
      data-animated={settings.animated}
    >
      <header>
        <div className="card-phone-identity">
          <span className="card-emblem" aria-hidden="true">
            {gameSuits[settings.game]}
          </span>
          <h1>{cardCatalog[settings.game].title}</h1>
        </div>
        <p className="card-phone-meta">
          {seatName(room, id)} · Ván {room.round}/{room.rounds}
        </p>
        <p className="card-phone-turn" data-turn={turn}>
          {!online
            ? "Đang kết nối lại"
            : room.paused
              ? "Tạm dừng"
              : !state
                ? "Đang chia bài"
                : turn
                  ? "Đến lượt bạn"
                  : state.done
                    ? "Ván kết thúc"
                    : "Đang chờ " + seatName(room, state.actor)}
        </p>
        {turn && <Clock deadline={state?.deadline ?? 0} />}
      </header>
      <section
        className="card-phone-play"
        aria-label="Bài trên bàn và bài trên tay"
      >
        {tan && (
          <>
            <div className="card-phone-context">
              <strong>Chất chủ {cardLabel(tan.trump).slice(-1)}</strong>
              <span>
                {seatName(room, tan.attacker)} tấn{" "}
                {seatName(room, tan.defender)} · Nọc còn {tan.deck} lá
              </span>
            </div>
            {defense && (
              <p className="card-context">
                Chọn lá trên tay rồi chọn ô cần đỡ, hoặc kéo lá lên ô đó.
              </p>
            )}
            <TableCards
              room={room}
              slots={tan.slots}
              target={target}
              eligible={settings.hints || defense ? legal : []}
              pick={defense ? setTarget : undefined}
            />
            <p>
              {tan.slots.filter((slot) => slot.defense === null).length} lá chưa
              đỡ · Còn tấn tối đa {tan.max - tan.slots.length} ·{" "}
              {tan.ranks.map((n) => ranks[n - 2]).join(", ")}
            </p>
          </>
        )}
        {state && !tan && (
          <>
            <div className="card-phone-context">
              <strong>
                {poker
                  ? "Bài chung · " + state.phase
                  : state.board.length
                    ? "Bộ cần chặn · " + state.phase
                    : state.phase}
              </strong>
              {poker && (
                <span>
                  {state.players.find((p) => p.id === id)?.stack ?? 0} chip của
                  bạn
                  {options
                    ? options.call
                      ? " · Cần theo " +
                        Math.min(options.call, options.stack) +
                        " chip"
                      : " · Có thể Check"
                    : ""}
                </span>
              )}
            </div>
            <div className="public-cards">
              {state.board.map((card) => (
                <Face card={card} key={card} />
              ))}
            </div>
          </>
        )}
        <p className="card-hand-label">
          Bài của bạn <strong>{cards.length} lá</strong>
        </p>
        <div className="private-cards" aria-label="Bài của bạn">
          {cards.map((card, index) => (
            <button
              type="button"
              key={card}
              data-card-id={card}
              style={
                {
                  "--deal-delay": Math.min(index, 10) * 24 + "ms",
                } as CSSProperties
              }
              data-trump={tan && suit(tan.trump) === suit(card)}
              aria-pressed={selected.includes(card)}
              onPointerDown={(e) => press(e, card)}
              onPointerMove={slide}
              onPointerUp={release}
              onPointerCancel={release}
              onClick={(e) => {
                if (!poker && e.detail === 0)
                  select((all) =>
                    all.includes(card)
                      ? all.filter((v) => v !== card)
                      : defense
                        ? [card]
                        : [...all, card],
                  );
              }}
            >
              <Face card={card} />
            </button>
          ))}
        </div>
        {preview && (
          <p>
            {selected.length} lá · {preview}
          </p>
        )}
      </section>
      <section className="card-phone-controls" aria-label="Thao tác chơi bài">
        {!poker && (
          <div className="card-actions">
            <label>
              Xếp bài
              <select value={sort} onChange={(e) => setSort(e.target.value)}>
                <option value="rank">Theo số</option>
                <option value="suit">Theo chất</option>
                <option value="group">Theo bộ</option>
              </select>
            </label>
            <button
              onClick={() => {
                select([]);
                setTarget(undefined);
              }}
            >
              Bỏ chọn
            </button>
            {settings.hints && (
              <button disabled={!turn} onClick={hintCards}>
                Gợi ý
              </button>
            )}
            {!defense && (
              <label className="card-toggle">
                <input
                  type="checkbox"
                  checked={swipe}
                  onChange={(e) => setSwipe(e.target.checked)}
                />
                Vuốt lên để xác nhận
              </label>
            )}
          </div>
        )}
        <div className="card-actions">
          {poker && (
            <>
              <button
                disabled={!turn || !options}
                onClick={() => setConfirm("fold")}
              >
                Fold
              </button>
              <button
                disabled={!turn || !options}
                onClick={() => send(options?.call ? "call" : "check")}
              >
                {options?.call
                  ? "Call " + Math.min(options.call, options.stack)
                  : "Check"}
              </button>
              {slider && (
                <>
                  <label>
                    Mức tăng
                    <input
                      type="range"
                      min={options.min}
                      max={options.max}
                      value={amount}
                      onChange={(e) => setAmount(+e.target.value)}
                    />
                  </label>
                  <button onClick={() => setAmount(options.min)}>
                    Tối thiểu
                  </button>
                  <button onClick={() => send("raise")}>
                    Đặt / tăng {amount}
                  </button>
                </>
              )}
              <button
                disabled={!turn || !allIn}
                onClick={() => setConfirm("all-in")}
              >
                All-in
              </button>
            </>
          )}
          {!poker &&
            (defense ? (
              <>
                <button
                  className="primary"
                  disabled={
                    !turn || selected.length !== 1 || target === undefined
                  }
                  onClick={() => send("defend")}
                >
                  Xác nhận đỡ
                </button>
                <button disabled={!turn} onClick={() => setConfirm("take")}>
                  Ôm bài
                </button>
              </>
            ) : (
              <>
                <button
                  className="primary"
                  disabled={(!turn && !outsideTurn) || !selected.length}
                  onClick={() => send(tan ? "attack" : "play")}
                >
                  {tan ? "Tấn bài" : "Đánh bài"}
                </button>
                <button
                  disabled={
                    !turn || !(tan ? tan.slots.length : state?.board.length)
                  }
                  onClick={() => send("pass")}
                >
                  {tan ? "Không tấn thêm" : "Bỏ lượt"}
                </button>
              </>
            ))}
        </div>
        {confirm && (
          <div role="alert" className="card-confirm">
            <p>
              Xác nhận{" "}
              {confirm === "take"
                ? "ôm toàn bộ bài trên bàn"
                : confirm === "attack"
                  ? "tấn bài"
                  : confirm === "play"
                    ? "đánh bài"
                    : confirm}
              ?
            </p>
            <button onClick={() => setConfirm(undefined)}>Hủy</button>
            <button className="primary" onClick={() => send(confirm)}>
              Xác nhận
            </button>
          </div>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </main>
  );
}
