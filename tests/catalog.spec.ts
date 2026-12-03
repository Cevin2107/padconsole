import { test, expect } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import { playableGameIds } from "../packages/shared/registry";
import type { RoomView, GameId, World } from "../packages/shared/model";
test("arcade mini games from admission to result on live server", async ({
  baseURL,
}) => {
  const endpoint = baseURL!;
  async function run(id: GameId) {
    const sockets: Socket[] = [];
    function connect() {
      const s = io(endpoint, { forceNew: true, autoConnect: false });
      sockets.push(s);
      return s;
    }
    function wait<T>(
      s: Socket,
      event: string,
      accept: (v: T) => boolean = () => true,
    ) {
      return new Promise<T>((ok, fail) => {
        const timeout = setTimeout(() => {
          s.off(event, handle);
          fail(Error(id + " timeout " + event));
        }, 110000);
        function handle(v: T) {
          if (accept(v)) {
            clearTimeout(timeout);
            s.off(event, handle);
            ok(v);
          }
        }
        s.on(event, handle);
      });
    }
    try {
      const host = connect();
      const created = wait<{ code: string }>(host, "seat");
      host.on("connect", () => host.emit("hello", { role: "host" }));
      host.connect();
      const { code } = await created;
      const ready = wait<RoomView>(
        host,
        "room",
        (r) => r.seats.length === 2 && r.seats.every((p) => p.ready),
      );
      for (let i = 0; i < 2; i++) {
        const p = connect();
        p.on("connect", () =>
          p.emit("hello", { role: "player", code, name: "Thử " + i }),
        );
        p.on("seat", () => p.emit("ready", true));
        p.connect();
      }
      await ready;
      host.emit("command", "select");
      const rejected = wait<string>(host, "problem");
      host.emit("command", "configure", {
        queue: ["crown"],
        map: "Miệng núi lửa",
        rounds: 1,
      });
      expect(await rejected).toBe("Cấu hình không hợp lệ.");
      host.emit("command", "configure", {
        queue: [id],
        map: "Miệng núi lửa",
        rounds: 1,
        ...(id === "color" && { colorSeconds: 30 }),
      });
      host.emit("command", "start");
      await wait<RoomView>(host, "room", (r) => r.phase === "PLAYING");
      let frames = 0;
      host.on("world", (w: World) => {
        if (w.t > 0) frames++;
      });
      const timer = setInterval(
        () =>
          sockets.slice(1).forEach((s, j) =>
            s.emit("input", {
              x: j ? 1 : -1,
              y: 0.1,
              action: Math.random() < 0.2,
            }),
          ),
        85,
      );
      try {
        const result = await wait<RoomView>(
          host,
          "room",
          (r) => r.phase === "FINAL_RESULT",
        );
        expect(Object.keys(result.points)).toHaveLength(2);
        expect(frames).toBeGreaterThan(5);
      } finally {
        clearInterval(timer);
      }
    } finally {
      sockets.forEach((s) => s.disconnect());
    }
  }
  // Games with dedicated setup flows and longer rounds have separate coverage.
  await Promise.all(playableGameIds.filter((id) => id !== "bird-count" && id !== "animal-park" && id !== "animal-kart" && id !== "animal-football" && id !== "zombie" && id !== "animal-kitchen" && id !== "gift-thief" && id !== "crown-capture" && id !== "forklift-frenzy").map(run));
});
