import { test, expect } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
test("two browser controllers, eight LAN clients, pause, reconnect, spectator and rematch", async ({
  browser,
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await expect(page.locator("code")).toBeVisible();
  const url = new URL(await page.locator("code").innerText());
  const code = url.searchParams.get("code")!;
  const phones = [];
  const bots: Socket[] = [];
  try {
    for (let i = 0; i < 2; i++) {
      const phone = await browser.newPage({
        viewport: { width: 812, height: 375 },
        hasTouch: true,
      });
      phones.push(phone);
      await phone.goto("/join?code=" + code);
      await phone.getByLabel("Tên người chơi").fill("Tay " + i);
      await phone.getByRole("button", { name: "Vào phòng" }).click();
      await phone
        .getByRole("button", { name: "Sẵn sàng", exact: true })
        .click();
    }
    for (let i = 2; i < 10; i++) {
      const s = io("http://127.0.0.1:4310", { forceNew: true });
      bots.push(s);
      await new Promise<void>((res, rej) => {
        s.on("problem", rej);
        s.once("connect", () =>
          s.emit("hello", { role: "player", name: "Máy " + i, code }),
        );
        s.once("seat", () => {
          s.emit("ready", true);
          res();
        });
      });
    }
    await expect(page.locator(".chip")).toHaveCount(10);
    await page.getByRole("button", { name: "Chọn game" }).click();
    await page.getByLabel("Số hiệp mỗi trận").selectOption("1");
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await expect(phones[0].locator(".stick")).toBeVisible({ timeout: 12000 });
    await expect(page.locator("canvas")).toBeVisible();
    await page.getByRole("button", { name: "Tạm dừng" }).click();
    const clock = await page.locator(".hud span").innerText();
    await page.waitForTimeout(1100);
    expect(await page.locator(".hud span").innerText()).toBe(clock);
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(phones[0].locator(".stick")).toBeVisible({ timeout: 10000 });
    await phones[0].reload();
    await expect(phones[0].locator(".stick")).toBeVisible();
    const pad = phones[0].locator(".stick"),
      box = (await pad.boundingBox())!;
    await phones[0].mouse.move(
      box.x + box.width * 0.89,
      box.y + box.height * 0.5,
    );
    await phones[0].mouse.down();
    await expect(phones[0].getByText(/Khán giả/)).toBeVisible();
    await phones[0].mouse.up();
    const timer = setInterval(
      () =>
        bots.forEach((s, j) =>
          s.emit("input", {
            x: Math.cos((2 * Math.PI * (j + 2)) / 10),
            y: Math.sin((2 * Math.PI * (j + 2)) / 10),
            action: false,
          }),
        ),
      60,
    );
    try {
      await expect(
        page.getByRole("heading", { name: "Tổng kết giải" }),
      ).toBeVisible({ timeout: 18000 });
    } finally {
      clearInterval(timer);
    }
    await expect(page.locator(".standing")).toHaveCount(10);
    await page.getByRole("button", { name: "Tái đấu" }).click();
    await expect(page.getByRole("button", { name: "Bắt đầu" })).toBeEnabled();
    expect(errors).toEqual([]);
  } finally {
    bots.forEach((s) => s.disconnect());
    for (const p of phones) await p.close();
  }
});
