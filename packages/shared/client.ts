import { io } from "socket.io-client";
import { useEffect, useState } from "react";
import type { RoomView } from "./model";
import type { PrivateCards } from "../cards/protocol";
export const socket = io({ autoConnect: false, reconnection: true, reconnectionDelay: 500, reconnectionDelayMax: 2500, transports: ["websocket"] });
let inputSequence = 0;
export const nextInputSequence = () => ++inputSequence;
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
        socket.timeout(1800).emit("pingTime", (err: Error | null) => {
          if (err) return;
          const ping = Math.round(performance.now() - t);
          setMs(ping);
          if (role === "player") socket.volatile.emit("reportPing", ping);
        });
      }
    }
    socket
      .on("connect", login)
      .on("room", setRoom)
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
        .off("room", setRoom)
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
