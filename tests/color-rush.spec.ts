import { test, expect, type Page } from "@playwright/test";
test("Golden Temple, Dash, host reload, timeout, scoring and rematch", async ({
  browser,
  page,
  baseURL,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const link = await page.locator("code").innerText();
  const code = new URL(link).searchParams.get("code");
  const phones: Page[] = [];
  try {
    for (const name of ["Lan", "Minh"]) {
      const phone = await browser.newPage({
        viewport: { width: 812, height: 390 },
        hasTouch: true,
      });
      phones.push(phone);
      await phone.goto(baseURL + "/join?code=" + code);
      await phone.getByLabel("Tên người chơi").fill(name);
      await phone.getByRole("button", { name: "Vào phòng" }).click();
      await phone
        .getByRole("button", { name: "Sẵn sàng", exact: true })
        .click();
    }
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await phones[0]
      .getByRole("button", { name: "Bật toàn màn hình", exact: true })
      .tap();
    await phones[0].getByRole("dialog", { name: "Mở rộng tay cầm" })
      .getByRole("button", { name: "Chạm để bật toàn màn hình" })
      .tap();
    await page.getByRole("button", { name: /Color Rush/ }).click();
    await page.getByLabel("Số hiệp mỗi trận").selectOption("1");
    await page.getByLabel("Thời gian Color Rush").selectOption("30");
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu" }).click();
    await expect
      .poll(async () => ({
        controls: await phones[0].locator(".pad").isVisible(),
        countdown: await page.locator(".count").isVisible(),
      }))
      .toEqual({ controls: true, countdown: true });
    await expect(phones[0].getByLabel("Joystick")).toBeVisible({
      timeout: 12000,
    });
    await expect(phones[0].locator(".paint-pad-stats")).toContainText(
      "10 điểm",
    );
    await phones[0].getByRole("button", { name: /DASH/ }).tap();
    await expect(phones[0].locator(".paint-pad-stats")).not.toContainText(
      "10 điểm",
    );
    await expect(page.locator("canvas")).toBeVisible();
    const score = page.locator(".territory-seat strong").first();
    await expect
      .poll(async () => Number(await score.textContent()))
      .toBeGreaterThan(10);
    await page.screenshot({ path: info.outputPath("golden-temple.png") });
    await page.getByRole("button", { name: "Tạm dừng", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Tiếp tục", exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(600);
    const pausedScore = await score.innerText();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Tiếp tục", exact: true }),
    ).toBeVisible();
    await expect(score).toHaveText(pausedScore);
    await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
    await expect(page.getByText("HẾT GIỜ", { exact: true })).toBeVisible({
      timeout: 40000,
    });
    await expect(page.locator(".paint-map span")).toHaveCount(108);
    await expect(page.locator(".paint-standing").first()).toContainText(
      "Trận 100",
    );
    await page.getByRole("button", { name: "Chơi lại" }).click();
    await expect(page.getByRole("button", { name: "Bắt đầu" })).toBeEnabled();
    expect(errors).toEqual([]);
  } finally {
    for (const phone of phones) await phone.close();
  }
});
