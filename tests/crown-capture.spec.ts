import { expect, test } from "@playwright/test";
import type { World } from "../packages/shared/model";

test("Crown Capture votes, renders a full twelve-player 3D arena and reconnects a controller", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(210_000);
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors: string[] = [];
  for (const p of [page, phone])
    p.on("pageerror", (e) => errors.push(e.message));
  let world: World | undefined;
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload === "string" && payload.startsWith('42["world",'))
        world = JSON.parse(payload.slice(2))[1];
    }),
  );
  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code")!;
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Cáo hoàng gia");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    for (let i = 0; i < 11; i++)
      await page
        .getByRole("button", { name: /Thêm bot/i })
        .first()
        .click();
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Crown Capture/ }).click();
    await page
      .getByRole("button", { name: "Xem hướng dẫn", exact: true })
      .click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".arena-map-vote article")).toHaveCount(8);
    await phone.getByRole("button", { name: "Chọn", exact: true }).tap();
    await expect(page.locator('[data-map="courtyard"]')).toContainText(
      "1 phiếu",
    );
    await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await expect(
      page.locator('.stage canvas[data-capture-renderer="3d"]'),
    ).toBeVisible();
    await expect(page.locator(".capture-hud ol li")).toHaveCount(12);
    await page.screenshot({ path: info.outputPath("courtyard-lineup.png") });
    await expect(phone.locator(".capture-pad")).toBeVisible({
      timeout: 15_000,
    });
    await expect.poll(() => world?.t ?? 0).toBeGreaterThan(0);
    await phone.getByRole("button", { name: /^DASH/ }).tap();
    await expect(phone.getByRole("button", { name: /^DASH/ })).toContainText(
      /\d\.\ds/,
    );
    await expect
      .poll(() => world?.players.some((p) => p.score > 0), { timeout: 18000 })
      .toBe(true);
    expect(world?.capture?.map).toBe("courtyard");
    await page.screenshot({ path: info.outputPath("royal-courtyard.png") });
    await phone.reload();
    await expect(phone.locator(".capture-pad")).toBeVisible();
    await expect(phone.locator(".phone-player")).toContainText("Cáo hoàng gia");
    await expect(page.getByText("ROYAL FRENZY · ×2")).toBeVisible({
      timeout: 135_000,
    });
    await expect(page.locator(".capture-ceremony canvas")).toBeVisible({
      timeout: 40_000,
    });
    await expect(page.locator(".capture-awards")).toContainText("Crown King");
    await page.screenshot({ path: info.outputPath("coronation.png") });
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});
