import { expect, test } from "@playwright/test";

test("Bomb Tag with a phone and a bot reaches results and rematches", async ({
  browser,
  page,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors: string[] = [];
  for (const client of [page, phone])
    client.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.setViewportSize({ width: 1440, height: 810 });
    await page.goto("/");
    const url = new URL(await page.locator("code").innerText());
    await phone.goto("/join?code=" + url.searchParams.get("code"));
    await phone.getByLabel("Tên người chơi").fill("Hổ nhanh");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).click();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
    await page.getByRole("button", { name: /Thêm bot/ }).click();
    await expect(page.locator(".chip")).toHaveCount(2);
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Bomb Tag/ }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".tag-hud")).toBeVisible();
    const fullscreen = phone.getByRole("button", {
      name: "Bật toàn màn hình", exact: true,
    });
    if (await fullscreen.isVisible()) {
      await fullscreen.tap();
      await phone.getByRole("dialog", { name: "Mở rộng tay cầm" })
        .getByRole("button", { name: "Chạm để bật toàn màn hình" }).tap();
    }
    await expect(phone.locator(".stick")).toBeVisible();
    await expect(page.getByRole("button", { name: "Tạm dừng", exact: true })).toBeVisible();
    await expect(page.getByText("GO!", { exact: true })).toHaveCount(0);
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await phone.getByRole("button", { name: /DASH/ }).tap();
    await expect(phone.locator(".dash small")).toHaveText(/^[0-9.]+ s$/);
    await expect(page.locator(".tag-clock")).toHaveAttribute(
      "data-urgent",
      "true",
      { timeout: 21000 },
    );
    await page.screenshot({ path: info.outputPath("party.png") });
    await phone.screenshot({ path: info.outputPath("controller.png") });
    await expect(page.getByText("lần truyền bom").first()).toBeVisible({
      timeout: 10000,
    });
    await expect(page.locator(".tag-winner")).toContainText("chiến thắng");
    await page.screenshot({ path: info.outputPath("results.png") });
    await page.getByRole("button", { name: "Chơi lại", exact: true }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".tag-clock")).toHaveAttribute(
      "data-urgent",
      "false",
    );
    await expect(page.locator(".tag-status")).toContainText("2/2 còn sống");
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});

test("a full Bomb Tag room starts with twelve bots", async ({ page }, info) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  const add = page.getByRole("button", { name: /Thêm bot/ });
  for (let i = 1; i <= 12; i++) {
    await add.click();
    await expect(page.locator(".chip")).toHaveCount(i);
  }
  await expect(add).toBeDisabled();
  await page.getByRole("button", { name: "Chọn game", exact: true }).click();
  await page.getByRole("button", { name: /^Bomb Tag/ }).click();
  await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
  await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(page.locator(".tag-status")).toContainText("12/12 còn sống");
  await expect(page.locator(".tag-hud p")).toContainText("đang giữ bom");
  await expect(page.locator(".count")).toHaveCount(0, { timeout: 8000 });
  await expect(page.getByText("GO!", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("twelve-bots.png") });
  await expect(page.locator(".tag-status")).toContainText("11/12 còn sống", { timeout: 24000 });
  await expect(page.locator(".tag-hud small").first()).toHaveText("Vòng 2");
  await page.screenshot({ path: info.outputPath("factory-after-shrink.png") });
});
