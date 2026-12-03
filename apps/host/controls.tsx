import {
  soundtracks,
  soundtrackAuthor,
  soundtrackLicense,
  soundtrackSource,
} from "../../packages/shared/music-catalog";
import { useEffect, useRef, useState } from "react";
import {
  prefs,
  saveAudioPreferences,
  unlock,
} from "../../packages/shared/audio";
import type { RoomView } from "../../packages/shared/model";

type Command = (name: string, value?: unknown) => void;

function SettingsDialog({ open, close }: { open: boolean; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [, refresh] = useState(0);
  useEffect(() => {
    const node = dialog.current!;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);
  const save = () => {
    saveAudioPreferences();
    refresh((n) => n + 1);
  };
  return (
    <dialog
      ref={dialog}
      className="host-settings"
      aria-labelledby="host-settings-title"
      onClose={close}
    >
      <header>
        <h2 id="host-settings-title">Cài đặt</h2>
        <button className="secondary compact" onClick={close}>
          Đóng
        </button>
      </header>
      <fieldset>
        <legend>Âm thanh</legend>
        {(
          [
            ["master", "Âm lượng chung"],
            ["music", "Nhạc nền"],
            ["sfx", "Hiệu ứng âm thanh"],
          ] as const
        ).map(([key, label]) => (
          <label key={key}>
            <span>
              <span id={`volume-${key}`}>{label}</span>
              <span aria-hidden="true">{Math.round(prefs[key] * 100)}%</span>
            </span>
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              aria-labelledby={`volume-${key}`}
              aria-valuetext={`${Math.round(prefs[key] * 100)}%`}
              value={prefs[key]}
              onChange={(event) => {
                prefs[key] = Number(event.currentTarget.value);
                save();
              }}
            />
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>Hiệu ứng hình ảnh</legend>
        {(
          [
            ["shake", "Rung màn hình"],
            ["flash", "Chớp khi va chạm"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="host-settings-check">
            <input
              type="checkbox"
              checked={prefs[key]}
              onChange={(event) => {
                prefs[key] = event.currentTarget.checked;
                save();
              }}
            />
            {label}
          </label>
        ))}
      </fieldset>
      <details className="host-audio-credits">
        <summary>Ghi công âm thanh</summary>
        <p>
          Nhạc nền của {soundtrackAuthor} ·{" "}
          <a href={soundtrackLicense}>CC BY 4.0</a>
        </p>
        <ul>
          {Object.values(soundtracks).map((track) => (
            <li key={track.source}>
              <a href={soundtrackSource(track.source)}>{track.title}</a>
            </li>
          ))}
        </ul>
        <p>
          Hiệu ứng từ <a href="https://kenney.nl/assets">Kenney</a> ·{" "}
          <a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>
        </p>
      </details>
    </dialog>
  );
}

function replay(room: RoomView, command: Command, replayZombie: () => void) {
  if (room.cardSettings || room.queue.length !== 1) return command("rematch");
  switch (room.game) {
    case "zombie":
      return replayZombie();
    case "animal-kart":
      return command("kartRematch");
    case "animal-football":
      return command("footballPlay");
    case "animal-kitchen":
      return command("kitchenRematch");
    default:
      return command("rematch");
  }
}

export function HostControls({
  room,
  command,
  replayZombie,
}: {
  room?: RoomView;
  command: Command;
  replayZombie: () => void;
}) {
  const [fullscreen, setFullscreen] = useState(
    () => !!document.fullscreenElement,
  );
  const [settings, setSettings] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState(false);
  const resume = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const sync = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (room?.paused) resume.current?.focus();
  }, [room?.paused]);
  const toggleScreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setFullscreenError(false);
    } catch {
      setFullscreenError(true);
    }
  };
  const playing = room?.phase === "PLAYING";
  useEffect(() => {
    setToolsOpen(false);
  }, [room?.phase, room?.paused]);
  const result =
    room?.phase === "FINAL_RESULT" || room?.phase === "ROUND_RESULT";
  return (
    <>
      <nav
        className="host-command-bar"
        data-playing={playing}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            setToolsOpen(false);
          }
        }}
        aria-label="Điều khiển chủ phòng"
      >
        {fullscreenError && (
          <p role="status">Không thể đổi chế độ toàn màn hình.</p>
        )}
        {room?.phase === "PLAYING" && !room.paused && (
          <button className="primary" onClick={() => command("pause")}>
            Tạm dừng
          </button>
        )}
        {result && room.game !== "bird-count" && (
          <button
            className="primary"
            onClick={() =>
              room.phase === "FINAL_RESULT"
                ? replay(room, command, replayZombie)
                : command("next")
            }
          >
            {room.phase === "FINAL_RESULT"
              ? "Chơi lại"
              : room.cardSettings
                ? "Ván tiếp"
                : "Tiếp theo"}
          </button>
        )}
        {playing && (
          <button
            className="secondary"
            aria-expanded={toolsOpen}
            aria-controls="host-more-tools"
            onClick={() => setToolsOpen((open) => !open)}
          >
            Công cụ
          </button>
        )}
        <div
          id="host-more-tools"
          className="host-more-tools"
          data-floating={playing}
          hidden={playing && !toolsOpen}
        >
          {room && !room.paused && room.phase !== "LOBBY" && (
            <button
              className="secondary"
              onClick={() =>
                command(
                  room.phase === "GAME_SELECTION" ? "waitingRoom" : "lobby",
                )
              }
            >
              {room.phase === "GAME_SELECTION" ? "Về phòng chờ" : "Về sảnh"}
            </button>
          )}
          <button
            className="secondary"
            onClick={() => {
              unlock();
              setToolsOpen(false);
              setSettings(true);
            }}
          >
            Cài đặt
          </button>
        </div>
        <button
          className="secondary host-fullscreen"
          disabled={!document.fullscreenEnabled && !fullscreen}
          onClick={() => void toggleScreen()}
        >
          {fullscreen ? "Thoát toàn màn hình" : "Toàn màn hình"}
        </button>
      </nav>
      {room?.paused && (
        <div className="pause-overlay">
          <section
            className="pause-panel"
            role="dialog"
            aria-labelledby="host-pause-title"
          >
            <h2 id="host-pause-title">Tạm dừng</h2>
            <button
              ref={resume}
              className="primary wide"
              onClick={() => command("resume")}
            >
              Tiếp tục
            </button>
            <div className="pause-actions">
              {!room.cardSettings && (
                <button
                  className="secondary"
                  onClick={() => command("restart")}
                >
                  Chơi lại hiệp
                </button>
              )}
              <button className="secondary" onClick={() => command("lobby")}>
                Về sảnh
              </button>
            </div>
          </section>
        </div>
      )}
      <SettingsDialog open={settings} close={() => setSettings(false)} />
    </>
  );
}
