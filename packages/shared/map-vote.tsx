import { useEffect, useState } from "react";
import { TrackPreview } from "../../games/animal-kart/ui";
import { trackById } from "../../games/animal-kart/tracks";
import { sumoMaps } from "../../games/sumo-battle/config";
import { socket } from "./client";
import { Avatar } from "./chrome";
import { stadium } from "../../games/animal-football/config";
import { StadiumPreview } from "../../games/animal-football/ui";
import type { MapName, RoomView } from "./model";
import "./map-vote.css";

export function MapVote({
  room,
  player,
  online = true,
}: {
  room: RoomView;
  player?: number;
  online?: boolean;
}) {
  const ballot = room.mapVote;
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(timer);
  }, []);
  if (!ballot || !ballot.options.length) return null;
  const kart = room.game === "animal-kart";
  const football = room.game === "animal-football";
  const title = (id: string) =>
    football
      ? id === "random"
        ? "Sân ngẫu nhiên"
        : stadium(id).title
      : kart
        ? trackById(id).title
        : sumoMaps[id as MapName].title;
  const phone = player !== undefined;
  const selected = phone ? ballot.votes[player] : undefined;
  const remaining = Math.max(0, Math.ceil((ballot.until - now) / 1000));
  const current = ballot.options[index % ballot.options.length];
  const options = ballot.winner
    ? [ballot.winner]
    : phone
      ? [current]
      : ballot.options;
  const votes = Object.values(ballot.votes);
  const move = (direction: number) =>
    setIndex(
      (i) => (i + direction + ballot.options.length) % ballot.options.length,
    );
  return (
    <section className="arena-map-vote" aria-label="Bình chọn bản đồ">
      <header>
        <h1>
          {ballot.winner
            ? "Bản đồ được chọn"
            : kart
              ? "Bình chọn đường đua"
              : "Bình chọn đấu trường"}
        </h1>
        {!ballot.winner && (
          <strong className="map-vote-clock">{remaining}s</strong>
        )}
      </header>
      {!phone && !ballot.winner && (
        <p>
          {votes.length}/
          {
            room.seats.filter(
              (seat) =>
                !seat.bot &&
                (seat.online || ballot.votes[seat.id] !== undefined),
            ).length
          }{" "}
          đã bình chọn · Chọn trên điện thoại
        </p>
      )}
      <div className="map-vote-grid">
        {options.map((id) => {
          const track = kart ? trackById(id) : undefined;
          const venue = football ? stadium(id) : undefined;
          return (
            <article key={id} data-map={id} data-selected={selected === id}>
              {track && <TrackPreview map={track} />}
              {football && <StadiumPreview id={id} />}
              {!track && !football && (
                <div className="sumo-map-preview" aria-hidden="true">
                  <i />
                </div>
              )}
              <h2>{title(id)}</h2>
              <p>
                {id === "random"
                  ? "Bốc thăm trong tám sân"
                  : (track?.scenery ??
                    venue?.hint ??
                    sumoMaps[id as MapName].hint)}
              </p>
              <strong>
                {votes.filter((vote) => vote === id).length} phiếu
              </strong>
              <div className="map-voters">
                {room.seats
                  .filter((p) => ballot.votes[p.id] === id)
                  .map((p) => (
                    <span key={p.id} title={p.name}>
                      <Avatar id={p.avatar ?? p.id} />
                    </span>
                  ))}
              </div>
            </article>
          );
        })}
      </div>
      {!phone && !ballot.winner && (
        <button
          className="primary map-vote-finish"
          disabled={!remaining}
          onClick={() => socket.emit("command", "finishMapVote")}
        >
          Kết thúc bình chọn
        </button>
      )}
      {phone && !ballot.winner && (
        <>
          <div className="map-vote-controls">
            <button
              type="button"
              aria-label="Trái"
              disabled={!remaining}
              onClick={() => move(-1)}
            >
              ◀
            </button>
            <button
              type="button"
              aria-label="Phải"
              disabled={!remaining}
              onClick={() => move(1)}
            >
              ▶
            </button>
            <button
              type="button"
              className="primary"
              disabled={!online || !remaining || selected === current}
              onClick={() => socket.emit("mapVote", current)}
            >
              {selected === current ? "Đã chọn" : "Chọn"}
            </button>
          </div>
          <p role="status">
            {!online
              ? "Đang kết nối lại"
              : selected
                ? `Đã chọn ${title(selected)}`
                : "Dùng trái và phải để xem map, rồi bấm Chọn."}
          </p>
        </>
      )}
    </section>
  );
}
