import { expect, test } from "@playwright/test";
import { roomCapacity } from "../packages/shared/model";
import { games, playableGameIds } from "../packages/shared/registry";
import { io } from "socket.io-client";

test("host adds one bot per click, removes bots, and starts Color Rush", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "AudioContext", {
      value: class {
        constructor() {
          throw new Error("Audio is unavailable");
        }
      },
    });
  });
  await page.goto("/");
  const add = page.getByRole("button", { name: "Thêm bot" });
  for (let i = 1; i <= roomCapacity; i++) {
    await add.click();
    await expect(page.locator(".chip")).toHaveCount(i);
  }
  await expect(add).toBeDisabled();
  for (let i = roomCapacity; i > 1; i--)
    await page
      .getByRole("button", { name: "Bỏ Bot " + i, exact: true })
      .click();
  await expect(page.locator(".chip")).toHaveCount(1);
  await page.getByRole("button", { name: "Chọn game", exact: true }).click();
  await page.getByRole("button", { name: "Thêm bot" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Đã thêm Bot 2." }),
  ).toBeVisible();
  await expect(page.locator(".chip")).toHaveCount(2);
  await page.getByRole("button", { name: "Bỏ Bot 2", exact: true }).click();
  await expect(page.locator(".chip")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /Sumo Battle/ })).toBeVisible();
  for (const id of playableGameIds)
    await expect(
      page.getByRole("button", { name: new RegExp(games[id].title) }),
    ).toBeVisible();
  await page.getByRole("button", { name: /Color Rush/ }).click();
  await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
  await expect(page.getByRole("button", { name: "Bắt đầu" })).toBeDisabled();
  await page.getByRole("button", { name: "Thêm bot" }).click();
  await page.getByRole("button", { name: "Bắt đầu" }).click();
  await expect(page.locator(".territory-seat")).toHaveCount(2);
  await expect
    .poll(
      async () =>
        Number(
          await page.locator(".territory-seat strong").first().textContent(),
        ),
      { timeout: 15000 },
    )
    .toBeGreaterThan(10);
});

test("Sumo supports one human with a bot and scores the surviving bot", async ({
  page,
  baseURL,
}) => {
  await page.goto("/");
  const code = new URL(await page.locator("code").innerText()).searchParams.get(
    "code",
  );
  const player = io(baseURL!, { forceNew: true });
  const admitted = new Promise<void>((ok, fail) => {
    player.on("connect", () =>
      player.emit("hello", { role: "player", code, name: "Mai" }),
    );
    player.once("seat", () => {
      player.emit("ready", true);
      ok();
    });
    player.once("problem", fail);
  });
  try {
    await admitted;
    await page.getByRole("button", { name: "Thêm bot" }).click();
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByLabel("Số hiệp mỗi trận").selectOption("1");
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await expect(page.locator(".sumo-flag")).toHaveCount(2);
    const timer = setInterval(
      () => player.emit("input", { x: 1, y: 0, action: false }),
      55,
    );
    try {
      await expect(
        page.locator(".sumo-standing").filter({ hasText: "Bot 2" }),
      ).toContainText("1 điểm", { timeout: 14000 });
    } finally {
      clearInterval(timer);
    }
  } finally {
    player.disconnect();
  }
});
