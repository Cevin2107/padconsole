import { io } from "socket.io-client";
import { useEffect, useState } from "react";
import type { Input, RoomView } from "./model";
import { createInputBuffer } from "./input-buffer";
import type { PrivateCards } from "../cards/protocol";
export const socket = io({ autoConnect: false, timeout: 7000, reconnection: true, reconnectionDelay: 350, reconnectionDelayMax: 2000, transports: ["websocket"] });
let inputSequence = 0;
let inputPing = 0;
let retry: ReturnType<typeof setTimeout> | undefined;

const controls = createInputBuffer(
  input => socket.volatile.compress(false).emit("input", { ...input, seq: ++inputSequence }),
  () => {
    const transport = socket.io.engine?.transport as
      | { writable: boolean; ws?: { bufferedAmount: number } }
      | undefined;
    return socket.connected && !!transport?.writable && (transport.ws?.bufferedAmount ?? 0) < 4096;
  },
);

function retryControls(pending: boolean) {
  if (!pending || retry !== undefined) return;
  retry = setTimeout(() => {
    retry = undefined;
    retryControls(controls.flush(performance.now()));
  }, 24);
}

export function clearControllerBuffer() {
  clearTimeout(retry);
  retry = undefined;
  controls.clear();
}

socket.on("disconnect", () => {
  clearControllerBuffer();
  inputPing = 0;
});
socket.on("roomLeft", clearControllerBuffer);

export function sendControllerInput(input: Input, force = false) {
  if (socket.connected) retryControls(controls.push(input, force, performance.now(), inputPing));
}

export function useRoom(role: "host" | "player") {
  const key = "arena:" + role;
  const [room, setRoom] = useState<RoomView>(),
    [hand, setHand] = useState<PrivateCards>(),
    [id, setId] = useState(-1),
    [error, setError] = useState(""),
    [exitNotice, setExitNotice] = useState(""),
    [lastCode, setLastCode] = useState(""),
    [online, setOnline] = useState(false),
    [ms, setMs] = useState(0);
  const hint = new URLSearchParams(location.search).get("code") || "";
  useEffect(() => {
    function login() {
      const saved = JSON.parse(sessionStorage.getItem(key) || "null");
      setOnline(role === "player" && (!saved || (!!hint && hint !== saved.code)));
      if (saved && (!hint || hint === saved.code))
        socket.emit("hello", { role, ...saved });
      else if (role === "host") socket.emit("hello", { role });
    }
    let controlsPhase: string | undefined;
    function updateRoom(next: RoomView) {
      const phase = [next.code, next.roundKey, next.phase, next.paused].join(":");
      if (phase !== controlsPhase && role === "player") clearControllerBuffer();
      controlsPhase = phase;
      setRoom(next);
    }
    function seat(data: { id: number; code: string; token: string }) {
      sessionStorage.setItem(
        key,
        JSON.stringify({
          ...data,
          name: sessionStorage.getItem("arena.name") || "Khách",
        }),
      );
      setOnline(true);
      setId(data.id);
      setLastCode(data.code);
      setError("");
      setExitNotice("");
      ping();
    }
    function issue(msg: string) {
      setError(msg);
      setExitNotice("");
      if (/hết hạn|đã đóng|Không tìm thấy/.test(msg)) {
        sessionStorage.removeItem(key);
        setRoom(undefined);
        setId(-1);
        setHand(undefined);
        if (role === "host") socket.emit("hello", { role });
        else setOnline(socket.connected);
      }
    }
    function off() {
      setOnline(false);
      setMs(0);
      setHand(undefined);
    }
    function roomLeft(message: string) {
      sessionStorage.removeItem(key);
      setRoom(undefined);
      setId(-1);
      setHand(undefined);
      setError("");
      setExitNotice(message);
    }
    function ping() {
      if (socket.connected) {
        const t = performance.now();
        const connection = socket.id;
        socket.timeout(1800).volatile.emit("pingTime", (err: Error | null) => {
          if (!socket.connected || socket.id !== connection) return;
          if (err) { setMs(0); return; }
          const ping = Math.round(performance.now() - t);
          setMs(ping);
          if (role === "player") {
            inputPing = ping;
            socket.volatile.emit("reportPing", ping);
          }
        });
      }
    }
    socket
      .on("connect", login)
      .on("room", updateRoom)
      .on("cardHand", setHand)
      .on("seat", seat)
      .on("roomLeft", roomLeft)
      .on("problem", issue)
      .on("disconnect", off);
    const recover = () => {
      if (!document.hidden && !socket.connected) socket.connect();
    };
    socket.connect();
    window.addEventListener("online", recover);
    document.addEventListener("visibilitychange", recover);
    const timer = setInterval(ping, 2000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("online", recover);
      document.removeEventListener("visibilitychange", recover);
      socket
        .off("connect", login)
        .off("room", updateRoom)
        .off("cardHand", setHand)
        .off("seat", seat)
        .off("roomLeft", roomLeft)
        .off("problem", issue)
        .off("disconnect", off);
      socket.disconnect();
    };
  }, [role, key, hint]);
  return { room, id, error, exitNotice, online, ms, hint: lastCode || hint, hand };
}
