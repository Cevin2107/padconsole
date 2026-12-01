import { test, expect } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
declare global {
  interface Window {
    arenaReport: { delay: number[]; frame: number[]; interval: number[] };
  }
}
test("measure ten-seat input to interpolated host render on loopback", async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.addInitScript(() => {
    const result: { delay: number[]; frame: number[]; interval: number[] } = {
      delay: [],
      frame: [],
      interval: [],
    };
    Object.assign(window, { arenaReport: result });
    let sample = 0,
      last = 0,
      tick = 0;
    window.addEventListener("arena:frame", (event) => {
      const d = (
        event as CustomEvent<{ sample: number; time: number; tick: number }>
      ).detail;
      if (last) result.frame.push(d.time - last);
      last = d.time;
      if (tick && d.tick !== tick) result.interval.push(d.tick - tick);
      tick = d.tick;
      if (d.sample && d.sample !== sample) {
        result.delay.push(d.time - d.sample);
        sample = d.sample;
      }
    });
  });
  await page.goto("/?benchmark");
  await expect(page.locator("code")).toBeVisible();
  const code = new URL(await page.locator("code").innerText()).searchParams.get(
    "code",
  );
  const clients: Socket[] = [];
  let timer: ReturnType<typeof setInterval> | undefined;
  try {
    for (let i = 0; i < 10; i++) {
      const s = io(baseURL!, { forceNew: true });
      clients.push(s);
      await new Promise<void>((ok) => {
        s.on("connect", () =>
          s.emit("hello", { role: "player", code, name: "QA " + i }),
        );
        s.once("seat", () => {
          s.emit("ready", true);
          ok();
        });
      });
    }
    await page.getByRole("button", { name: "Chọn game" }).click();
    if (process.env.ARENA_BENCH_COLOR === "1")
      await page.getByRole("button", { name: /Color Rush/ }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    if (process.env.ARENA_BENCH_COLOR !== "1")
      await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await page.waitForTimeout(4700);
    let i = 0;
    timer = setInterval(() => {
      i++;
      clients.forEach((s, j) =>
        s.emit("input", {
          x: i % 2 ? 0.2 : -0.2,
          y: 0,
          action: false,
          ...(!j ? { sample: Date.now() } : {}),
        }),
      );
    }, 100);
    await page.waitForTimeout(8000);
    const r = await page.evaluate(() => window.arenaReport);
    const pct = (a: number[], p: number) =>
      [...a].sort((x, y) => x - y)[
        Math.min(a.length - 1, Math.floor(a.length * p))
      ];
    console.log(
      JSON.stringify({
        samples: r.delay.length,
        p50ms: pct(r.delay, 0.5),
        p95ms: pct(r.delay, 0.95),
        medianFPS: 1000 / pct(r.frame, 0.5),
        medianBroadcastHz: 1 / pct(r.interval, 0.5),
      }),
    );
    expect(r.delay.length).toBeGreaterThan(35);
  } finally {
    clearInterval(timer);
    clients.forEach((s) => s.disconnect());
  }
});
