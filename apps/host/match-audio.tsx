import { useEffect, useRef } from "react";
import {
  onAudioPreferences,
  prefs,
  prepareSounds,
  sound,
  unlock,
} from "../../packages/shared/audio";
import { soundtracks } from "../../packages/shared/music-catalog";
import { socket } from "../../packages/shared/client";
import type { GameId, RoomView, World } from "../../packages/shared/model";

function intense(game: GameId, world: World) {
  const left = world.limit - world.t;
  switch (game) {
    case "crown-capture":
      return left <= 20;
    case "gift-thief":
      return left <= 30;
    case "sumo":
    case "color":
      return left <= 10;
    case "bomb-tag":
      return (
        !!world.tag && world.holder >= 0 && world.tag.expires - world.t <= 5
      );
    case "animal-kart":
      return !!world.kart?.finalLap;
    case "animal-football":
      return (
        !!world.football &&
        (world.football.overtime || world.football.elapsed >= 150)
      );
    case "forklift-frenzy":
      return !!world.forklift && world.forklift.roundEnd - world.t <= 5;
    case "animal-kitchen":
      return (
        !!world.kitchen &&
        !world.kitchen.practice &&
        world.kitchen.mode !== "endless" &&
        left <= 30
      );
    case "symbol-survival":
      return (
        !!world.symbol &&
        (world.symbol.phase === "showdown" || world.symbol.round >= 5)
      );
    case "zombie":
      return (
        !!world.zombie &&
        (world.zombie.stage === "boss" || world.zombie.wave >= 6)
      );
    default:
      return false;
  }
}

export function MatchAudio({
  room,
  online,
}: {
  room?: RoomView;
  online: boolean;
}) {
  const player = useRef<HTMLAudioElement>(null);
  const phase = room?.phase;
  const game =
    room && !room.cardSettings && Object.hasOwn(soundtracks, room.game)
      ? room.game
      : undefined;
  const active = !!game && online && !room?.paused && phase === "PLAYING";
  const track =
    game &&
    (phase === "COUNTDOWN" || phase === "PLAYING" || phase === "GIFT_INTRO")
      ? game
      : undefined;
  const count = room?.count;
  const priorPhase = useRef<string>(undefined);

  useEffect(() => {
    if (player.current) player.current.currentTime = 0;
  }, [room?.roundKey]);

  useEffect(() => {
    const element = player.current;
    if (!element || !track) return;
    element.playbackRate = 1;
    const update = (world: World) => {
      const rate = intense(track, world) ? 1.12 : 1;
      if (element.playbackRate !== rate) element.playbackRate = rate;
    };
    socket.on("world", update);
    return () => {
      socket.off("world", update);
    };
  }, [track]);

  useEffect(() => {
    const element = player.current;
    if (!element) return;
    function sync() {
      element!.volume = Math.max(0, Math.min(1, prefs.music * prefs.master));
      if (active && element!.volume > 0) {
        if (element!.paused) void element!.play().catch(() => {});
      } else element!.pause();
    }
    function gesture() {
      unlock();
      prepareSounds();
      sync();
    }
    sync();
    const unsubscribe = onAudioPreferences(sync);
    window.addEventListener("pointerdown", gesture);
    window.addEventListener("keydown", gesture);
    return () => {
      unsubscribe();
      window.removeEventListener("pointerdown", gesture);
      window.removeEventListener("keydown", gesture);
    };
  }, [active, track]);

  useEffect(() => {
    const previous = priorPhase.current;
    priorPhase.current = phase;
    if (!game || room?.paused) return;
    if (phase === "COUNTDOWN" && count) sound("countdown");
    if (phase === "PLAYING" && previous === "COUNTDOWN") sound("start");
    if (phase === "TIME_UP") sound("finish");
  }, [game, phase, count, room?.paused]);

  return (
    <audio
      ref={player}
      src={track ? "/audio/music/" + (track === "animal-park" ? "animal-kitchen" : track) + ".mp3" : undefined}
      preload={track ? "metadata" : "none"}
      loop
      data-match-music={track}
    />
  );
}
