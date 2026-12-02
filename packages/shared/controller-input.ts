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
    };
    const timer = window.setInterval(() => {
      if (!document.hidden && socket.connected) callbacks.current.send();
    }, interval);
    window.addEventListener("blur", release);
    window.addEventListener("pagehide", release);
    document.addEventListener("visibilitychange", release);
    socket.on("disconnect", release);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("blur", release);
      window.removeEventListener("pagehide", release);
      document.removeEventListener("visibilitychange", release);
      socket.off("disconnect", release);
      release();
    };
  }, [interval]);
}
