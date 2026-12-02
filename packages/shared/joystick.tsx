import { useRef, useState, type PointerEvent } from "react";

export function useJoystick(change: (x: number, y: number, edge: boolean) => void) {
  const touch = useRef<{ id: number; x: number; y: number; started: boolean } | null>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  function reset() {
    touch.current = null;
    setOrigin(null);
  }
  function release(e: PointerEvent<HTMLDivElement>) {
    if (touch.current?.id !== e.pointerId) return;
    reset();
    change(0, 0, true);
  }
  return {
    reset,
    props: {
      origin,
      knob,
      onPointerDown(e: PointerEvent<HTMLDivElement>) {
        if (touch.current || e.button !== 0) return;
        const bounds = e.currentTarget.getBoundingClientRect();
        touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY, started: false };
        e.currentTarget.setPointerCapture(e.pointerId);
        setOrigin({ x: e.clientX - bounds.left, y: e.clientY - bounds.top });
        change(0, 0, true);
      },
      onPointerMove(e: PointerEvent<HTMLDivElement>) {
        const start = touch.current;
        if (start?.id !== e.pointerId) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        const range = Math.max(42, Math.hypot(dx, dy));
        const x = dx / range, y = dy / range;
        if (knob.current) knob.current.style.transform = `translate(${x * 30}px, ${y * 30}px)`;
        const started = !start.started && Math.hypot(x, y) >= .08;
        if (started) start.started = true;
        change(x, y, started);
      },
      onPointerUp: release,
      onPointerCancel: release,
      onLostPointerCapture: release,
    },
  };
}

export function Joystick({ origin, knob, ...events }: ReturnType<typeof useJoystick>["props"]) {
  return <div className="stick" role="group" aria-label="Joystick" {...events}>
    <span className="stick-hint" aria-hidden="true">Chạm và kéo để di chuyển</span>
    {origin && <div className="stick-ring" aria-hidden="true" style={{ left: origin.x, top: origin.y }}>
      <span ref={knob} />
    </div>}
  </div>;
}
