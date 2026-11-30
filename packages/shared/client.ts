import { io } from "socket.io-client";
import { useEffect, useState } from "react";
import type { RoomView } from "./model";
import type { PrivateCards } from "../cards/protocol";
export const socket = io({ autoConnect: false, reconnection: true, transports: ["websocket"] });
export function useRoom(role: "host" | "player") {
  const key = "arena:" + role;
  const [room, setRoom] = useState<RoomView>(),
    [hand, setHand] = useState<PrivateCards>(),
    [id, setId] = useState(-1),
    [error, setError] = useState(""),
    [online, setOnline] = useState(false),
    [ms, setMs] = useState(0);
  const hint = new URLSearchParams(location.search).get("code") || "";
  useEffect(() => {
    function login() {
      setOnline(true);
      const saved = JSON.parse(sessionStorage.getItem(key) || "null");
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
      setId(data.id);
      setError("");
    }
    function issue(msg: string) {
      setError(msg);
      if (/hết hạn|đã đóng|Không tìm thấy/.test(msg)) {
        sessionStorage.removeItem(key);
        setRoom(undefined);
        if (role === "host") socket.emit("hello", { role });
      }
    }
    function off() {
      setOnline(false);
      setHand(undefined);
    }
    function ping() {
      if (socket.connected) {
        const t = performance.now();
        socket.timeout(1800).emit("pingTime", (err: Error | null) => {
          if (!err) setMs(Math.round(performance.now() - t));
        });
      }
    }
    socket
      .on("connect", login)
      .on("room", setRoom)
      .on("cardHand", setHand)
      .on("seat", seat)
      .on("problem", issue)
      .on("disconnect", off);
    socket.connect();
    const timer = setInterval(ping, 2000);
    return () => {
      clearInterval(timer);
      socket
        .off("connect", login)
        .off("room", setRoom)
        .off("cardHand", setHand)
        .off("seat", seat)
        .off("problem", issue)
        .off("disconnect", off);
      socket.disconnect();
    };
  }, [role, key, hint]);
  return { room, id, error, online, ms, hint, hand };
}
