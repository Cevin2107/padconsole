import type { Input } from "./model";

const buttons = [
  "action", "shoot", "cancelShot", "footballSkill", "sprint", "gas", "brake", "drift",
  "kitchenWork", "giftItem", "forkUp", "forkDown", "forkBoost", "forkFling", "forkReset",
] as const;

const edgeLifetime = 180;
const stateLifetime = 250;
type Sample = { input: Input; at: number };

export function createInputBuffer(send: (input: Input) => void, ready: () => boolean) {
  const edges: Sample[] = [];
  let latest: Sample | undefined;
  let observed: Input | undefined;
  let sentAt = -Infinity;

  function flush(now: number) {
    while (edges.length && now - edges[0].at > edgeLifetime) {
      const expired = edges.shift();
      if (latest === expired) latest = undefined;
    }
    if (latest && now - latest.at > stateLifetime) latest = undefined;
    if (!ready()) return;
    const next = edges.shift() ?? latest;
    if (!next) return;
    if (next === latest) latest = undefined;
    send(next.input);
    sentAt = now;
  }

  return {
    push(input: Input, force: boolean, now: number) {
      const state = {
        ...input,
        x: Math.round(input.x * 256) / 256,
        y: Math.round(input.y * 256) / 256,
      };
      const moving = !!(state.x || state.y);
      const changed = buttons.some(key => !!state[key] !== !!observed?.[key]);
      const wasMoving = !!(observed?.x || observed?.y);
      const stopped = !moving && wasMoving;
      const started = moving && !wasMoving;
      const urgent = force || changed || stopped;
      const active = moving || buttons.some(key => state[key]);
      observed = state;
      if (urgent) {
        latest = { input: state, at: now };
        edges.push(latest);
        // Keep a quick press/release pair and the newest transition under congestion.
        if (edges.length > 3) edges.shift();
      } else if (started || now - sentAt >= (active ? 40 : 200)) {
        latest = { input: state, at: now };
      }
      flush(now);
      return !!latest || edges.length > 0;
    },
    flush(now: number) {
      flush(now);
      return !!latest || edges.length > 0;
    },
    clear() {
      edges.length = 0;
      latest = observed = undefined;
      sentAt = -Infinity;
    },
  };
}
