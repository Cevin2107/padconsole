import { test, expect, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { World } from "../packages/shared/model";
test("two browser controllers, eight LAN clients, pause, reconnect, spectator and rematch", async ({
  browser,
  page,
  baseURL,
}, info) => {
  const errors: string[] = [];
  let world: World | undefined;
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", socket => socket.on("framereceived", ({ payload }) => {
    if (typeof payload === "string" && payload.startsWith('42["world",'))
      world = JSON.parse(payload.slice(2))[1] as World;
  }));
  await page.goto("/");
  await expect(page.locator("code")).toBeVisible();
  await page.screenshot({ path: info.outputPath("sumo-lobby.png") });
  const url = new URL(await page.locator("code").innerText());
  const code = url.searchParams.get("code")!;
  const phones: Page[] = [];
  const bots: Socket[] = [];
  let releases = 0;
  try {
    for (let i = 0; i < 2; i++) {
      const phone = await browser.newPage({
        viewport:
          i === 0 ? { width: 812, height: 375 } : { width: 390, height: 844 },
        hasTouch: true,
      });
      phones.push(phone);
      if (i === 0) phone.on("websocket", ws => ws.on("framesent", ({ payload }) => {
        if (typeof payload === "string" && payload.startsWith('42["releaseControls"')) releases++;
      }));
      if (i === 1)
        await phone.addInitScript(() => {
          Object.defineProperty(document, "fullscreenEnabled", { value: false });
          Object.defineProperty(document, "webkitFullscreenEnabled", { value: false });
          Object.defineProperty(navigator, "userAgent", { value: "iPhone Safari" });
        });
      await phone.goto(i === 1 ? "/join" : "/join?code=" + code);
      if (i === 1) {
        const roomCode = phone.getByLabel("Mã phòng");
        await roomCode.fill(code);
        await phone.setViewportSize({ width: 390, height: 310 });
        await expect(roomCode).toBeFocused();
        await expect(phone.getByRole("dialog")).toHaveCount(0);
        await phone.setViewportSize({ width: 390, height: 844 });
        await expect(roomCode).toBeFocused();
      }
      await phone.getByLabel("Tên người chơi").fill("Tay " + i);
      await phone.getByRole("button", { name: "Vào phòng" }).click();
      await phone
        .getByRole("button", { name: "Sẵn sàng", exact: true })
        .click();
    }
    for (let i = 2; i < 10; i++) {
      const s = io(baseURL!, { forceNew: true });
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
    await expect(
      phones[1].getByRole("dialog", { name: "Xoay ngang điện thoại" }),
    ).toBeVisible();
    await phones[1].setViewportSize({ width: 844, height: 390 });
    const fallback = phones[1].getByRole("dialog", { name: "Mở rộng tay cầm" });
    await expect(fallback.getByText(/Thêm vào MH chính/)).toBeVisible();
    await fallback.getByRole("button", { name: "Dùng hết vùng hiển thị" }).tap();
    await expect(fallback).toBeHidden();
    await expect(phones[1].locator(".controller-fullscreen")).toHaveAttribute("data-expanded", "true");
    const fullscreenPrompt = phones[0].getByRole("button", {
      name: "Bật toàn màn hình", exact: true,
    });
    const exitFullscreen = phones[0].getByRole("button", {
      name: "Thoát toàn màn hình",
    });
    await fullscreenPrompt.tap();
    await expect(exitFullscreen).toBeVisible();
    await expect(fullscreenPrompt).toHaveCount(0);
    await exitFullscreen.tap();
    await phones[0]
      .getByRole("button", { name: "Bật toàn màn hình", exact: true })
      .tap();
    await expect(exitFullscreen).toBeVisible();
    await page.getByLabel("Số hiệp mỗi trận").selectOption("1");
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await expect(phones[1].locator(".stick")).toBeVisible({ timeout: 12000 });
    await phones[1].setViewportSize({ width: 390, height: 844 });
    await expect(
      phones[1].getByRole("heading", { name: "Xoay ngang điện thoại" }),
    ).toBeVisible();
    await expect
      .poll(() => phones[0].evaluate(() => Boolean(document.fullscreenElement)))
      .toBe(true);
    await expect(phones[0].locator(".stick")).toBeVisible({ timeout: 18000 });
    await exitFullscreen.tap();
    await expect(fullscreenPrompt).toBeVisible();
    await fullscreenPrompt.tap();
    await expect(exitFullscreen).toBeVisible();
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.locator(".sumo-flag")).toHaveCount(10);
    await expect(page.getByRole("button", { name: "Tạm dừng", exact: true })).toBeVisible();
    await expect(page.getByText("GO!", { exact: true })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath("sumo-island.png") });
    await phones[0].screenshot({
      path: info.outputPath("sumo-controller.png"),
    });
    await phones[0].getByRole("button", { name: /DASH/ }).tap();
    await expect(phones[0].locator(".dash small")).toHaveText(/^[0-9.]+ s$/);
    const beforeBlur = releases;
    await phones[0].evaluate(() => window.dispatchEvent(new Event("blur")));
    await expect.poll(() => releases).toBeGreaterThan(beforeBlur);
    await expect(phones[0].locator(".stick-ring")).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("button", { name: "Tạm dừng", exact: true })).toBeVisible();
    await expect(page.locator(".sumo-flag")).toHaveCount(10);
    await page.getByRole("button", { name: "Tạm dừng" }).click();
    await expect(page.getByRole("button", { name: "Tiếp tục" })).toBeVisible();
    const clock = await page.locator(".sumo-clock span").innerText();
    await page.waitForTimeout(1100);
    expect(await page.locator(".sumo-clock span").innerText()).toBe(clock);
    await page.reload();
    await expect(page.getByRole("button", { name: "Tiếp tục" })).toBeVisible();
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(phones[0].locator(".stick")).toBeVisible({ timeout: 10000 });
    await phones[0].reload();
    await phones[0]
      .getByRole("button", { name: "Bật toàn màn hình", exact: true })
      .tap();
    await expect(phones[0].locator(".stick")).toBeVisible({ timeout: 12000 });
    const pad = phones[0].locator(".stick"),
      ring = pad.locator(".stick-ring"),
      box = (await pad.boundingBox())!,
      bottom = box.y + box.height * 0.85;
    await expect(ring).toHaveCount(0);
    await phones[0].mouse.move(box.x + 24, bottom);
    await phones[0].mouse.down();
    await expect(ring).toHaveCSS("left", "24px");
    await expect(ring.locator("span")).toHaveCSS("transform", "none");
    await phones[0].mouse.up();
    await expect(ring).toHaveCount(0);

    await phones[0].mouse.move(box.x + 96, bottom);
    await phones[0].mouse.down();
    await expect(ring).toHaveCSS("left", "96px");
    await phones[0].mouse.move(box.x + 156, bottom);
    await expect(ring.locator("span")).toHaveCSS(
      "transform",
      "matrix(1, 0, 0, 1, 30, 0)",
    );
    const fighter = world?.players.find(player => player.name === "Tay 0");
    expect(fighter).toBeDefined();
    const outward = Math.atan2(fighter!.y, fighter!.x);
    await phones[0].mouse.move(
      box.x + 96 + Math.cos(outward) * 60,
      bottom + Math.sin(outward) * 60,
    );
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
        page.getByRole("heading", { name: "Kết quả trận" }),
      ).toBeVisible({ timeout: 18000 });
    } finally {
      clearInterval(timer);
    }
    await expect(page.locator(".standing")).toHaveCount(10);
    await page.screenshot({ path: info.outputPath("sumo-results.png") });
    await page.getByRole("button", { name: "Chơi lại" }).click();
    await expect(page.getByRole("button", { name: "Bắt đầu" })).toBeEnabled();
    expect(errors).toEqual([]);
  } finally {
    bots.forEach((s) => s.disconnect());
    for (const p of phones) await p.close();
  }
});
