import { test, expect } from "@playwright/test";
import { io, type Socket } from "socket.io-client";

test("twenty completed Sumo rounds release canvases and keep JS heap growth below threshold", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(240000);
  const clients: Socket[] = [];
  await page.goto("/");
  const code = new URL(await page.locator("code").innerText()).searchParams.get(
    "code",
  );
  const cdp = await page.context().newCDPSession(page);
  async function heap() {
    await cdp.send("HeapProfiler.collectGarbage");
    return (await cdp.send("Runtime.getHeapUsage")).usedSize;
  }
  try {
    for (let i = 0; i < 2; i++) {
      const s = io(baseURL!, { forceNew: true });
      clients.push(s);
      await new Promise<void>((resolve, reject) => {
        s.once("connect", () =>
          s.emit("hello", { role: "player", code, name: "Atleta " + i }),
        );
        s.once("problem", reject);
        s.once("seat", () => {
          s.emit("ready", true);
          resolve();
        });
      });
    }
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByLabel("Số hiệp mỗi trận").selectOption("1");
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    let baseline = 0,
      last = 0;
    for (let i = 0; i < 20; i++) {
      await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
      await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
      await expect(page.locator("canvas")).toHaveCount(1);
      const lag = i % 2 === 0 ? 50 : 100;
      let pending: ReturnType<typeof setTimeout>;
      const move = setInterval(() => {
        pending = setTimeout(
          () => clients[0].emit("input", { x: 1, y: 0, action: false }),
          lag,
        );
      }, 110);
      try {
        await expect(page.getByRole("button", { name: "Chơi lại" })).toBeVisible(
          { timeout: 14000 },
        );
      } finally {
        clearInterval(move);
        clearTimeout(pending!);
      }
      await expect(page.locator("canvas")).toHaveCount(0);
      if (i === 2) baseline = await heap();
      if (i === 19) last = await heap();
      await page.getByRole("button", { name: "Chơi lại" }).click();
    }
    const growth = Math.round((last - baseline) / 1024);
    console.log(
      JSON.stringify({
        matches: 20,
        baselineBytes: baseline,
        finalBytes: last,
        growthKiB: growth,
        artificialInputDelayMs: [50, 100],
      }),
    );
    expect(growth).toBeLessThan(8192);
  } finally {
    clients.forEach((s) => s.disconnect());
    await cdp.detach();
  }
});
