import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { RoomView } from "../packages/shared/model";

test("three legs carry points forward and reuse seats", async ({ baseURL }) => {
  const sockets: Socket[] = [];
  function connect(role: "host" | "player", fields: object) {
    const s = io(baseURL!, {
      forceNew: true,
      autoConnect: false,
    });
    sockets.push(s);
    s.on("connect", () => s.emit("hello", { role, ...fields }));
    const admitted = new Promise<{ code: string; id: number }>(
      (resolve, reject) => {
        s.once("seat", resolve).once("problem", reject);
      },
    );
    s.connect();
    return { s, admitted };
  }
  function room(s: Socket, predicate: (r: RoomView) => boolean) {
    return new Promise<RoomView>((resolve, reject) => {
      const timer = setTimeout(() => {
        s.off("room", listener);
        reject(Error("timeout"));
      }, 13000);
      function listener(r: RoomView) {
        if (!predicate(r)) return;
        clearTimeout(timer);
        s.off("room", listener);
        resolve(r);
      }
      s.on("room", listener);
    });
  }
  try {
    const { s: host, admitted } = connect("host", {});
    const { code } = await admitted;
    const ready = room(
      host,
      (r) => r.seats.length === 2 && r.seats.every((p) => p.ready),
    );
    for (const name of ["A", "B"]) {
      const { s, admitted: joined } = connect("player", { code, name });
      await joined;
      s.emit("ready", true);
    }
    await ready;
    host.emit("command", "select");
    host.emit("command", "configure", {
      queue: ["sumo", "sumo", "sumo"],
      map: "Đảo nổi",
      rounds: 1,
    });
    for (let leg = 0; leg < 3; leg++) {
      const result = room(
        host,
        (r) =>
          r.leg === leg &&
          r.phase === (leg === 2 ? "FINAL_RESULT" : "ROUND_RESULT"),
      );
      const voting = room(host, (r) => r.leg === leg && r.phase === "MAP_VOTE");
      host.emit("command", "start");
      await voting;
      host.emit("command", "finishMapVote");
      const timer = setInterval(
        () => sockets[1].emit("input", { x: 1, y: 0, action: false }),
        60,
      );
      try {
        const r = await result;
        expect(r.seats).toHaveLength(2);
        expect(r.points).toEqual({ 0: (leg + 1) * 10, 1: (leg + 1) * 100 });
      } finally {
        clearInterval(timer);
      }
      if (leg < 2) {
        const tutorial = room(
          host,
          (r) => r.leg === leg + 1 && r.phase === "TUTORIAL",
        );
        host.emit("command", "next");
        await tutorial;
      }
    }
  } finally {
    sockets.forEach((s) => s.disconnect());
  }
});
