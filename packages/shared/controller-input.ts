import { useEffect, useRef } from "react";
import { clearControllerBuffer, socket } from "./client";

/** Keep held input alive without carrying a gesture across a connection or page change. */
export function useControllerInput(
  send: () => void,
  reset: () => void,
  interval = 50,
) {
  const callbacks = useRef({ send, reset });
  callbacks.current = { send, reset };
  useEffect(() => {
    const release = () => {
      clearControllerBuffer();
      callbacks.current.reset();
      if (socket.connected) socket.emit("releaseControls");
    };
    const timer = window.setInterval(() => {
      if (!document.hidden && socket.connected) callbacks.current.send();
    }, interval);
    window.addEventListener("blur", release);
    window.addEventListener("pagehide", release);
    const onVisibility = () => { if (document.hidden) release(); };
    document.addEventListener("visibilitychange", onVisibility);
    socket.on("disconnect", release);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("blur", release);
      window.removeEventListener("pagehide", release);
      document.removeEventListener("visibilitychange", onVisibility);
      socket.off("disconnect", release);
      release();
    };
  }, [interval]);
}
