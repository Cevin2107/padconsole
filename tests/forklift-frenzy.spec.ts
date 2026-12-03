import { expect, test } from "@playwright/test";
import { io } from "socket.io-client";
import type { World } from "../packages/shared/model";

test("Forklift Frenzy renders a 3D match and receives phone input", async ({
  page,
  browser,
  baseURL,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const other = io(baseURL!, { autoConnect: false, forceNew: true });
  const errors: string[] = [];
  let world: World | undefined;
  page.on("pageerror", (e) => errors.push(e.message));
  phone.on("pageerror", (e) => errors.push(e.message));
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload === "string" && payload.startsWith('42["world",'))
        world = JSON.parse(payload.slice(2))[1];
    }),
  );
  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    const host = await page.goto("/");
    expect(host?.ok()).toBe(true);
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code")!;
    other.on("connect", () =>
      other.emit("hello", { role: "player", code, name: "Mèo" }),
    );
    other.on("seat", () => other.emit("ready", true));
    other.connect();
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Thỏ");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    await expect(page.locator(".chip")).toHaveCount(2);
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Forklift Frenzy/ }).click();
    await page
      .getByRole("button", { name: "Xem hướng dẫn", exact: true })
      .click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".canvas canvas")).toBeVisible();
    await expect(page.locator(".fork-clock")).toContainText("1:30");
    await expect(page.locator(".fork-clock")).toContainText("CHUNG KẾT");
    await expect(phone.locator(".fork-pad")).toBeVisible({ timeout: 30000 });
    const lift = phone.locator('[data-action="forkUp"]');
    const bounds = (await lift.boundingBox())!;
    await phone.mouse.move(
      bounds.x + bounds.width / 2,
      bounds.y + bounds.height / 2,
    );
    await phone.mouse.down();
    const height = () => {
      const player = world?.players.find((p) => p.name === "Thỏ");
      return player ? (world?.forklift?.trucks[player.id].height ?? 0) : 0;
    };
    await expect.poll(height, { timeout: 20000 }).toBeGreaterThan(0.4);
    await phone.mouse.up();
    await phone.screenshot({
      path: info.outputPath("forklift-controller.png"),
    });
    await page.screenshot({ path: info.outputPath("busy-warehouse.png") });
    await expect(page.locator(".fork-results h2")).toContainText(
      "chiến thắng",
      { timeout: 120000 },
    );
    await expect(page.locator(".fork-results .standing")).toHaveCount(2);
    await page.screenshot({ path: info.outputPath("forklift-winner.png") });
    expect(errors).toEqual([]);
  } finally {
    other.disconnect();
    await phone.close();
  }
});
