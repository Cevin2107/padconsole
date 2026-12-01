import { expect, test } from "@playwright/test";

test("Sumo invites a player from the tutorial and loads the voted map after the timer", async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  const room = await page.locator(".share code").innerText();
  const code = new URL(room).searchParams.get("code");
  await page.getByRole("button", { name: "Thêm bot" }).click();
  await expect(page.locator(".chip")).toHaveCount(1);
  await page.getByRole("button", { name: "Chọn game", exact: true }).click();
  await expect(
    page.getByText(`Mã phòng ${code}`, { exact: true }),
  ).toBeVisible();
  await expect(page.getByLabel("Bản đồ", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
  await page.getByText("Mời người chơi", { exact: true }).click();
  await expect(page.getByAltText("QR vào phòng")).toBeVisible();
  await expect(page.locator(".share code")).toHaveText(room);

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await phone.goto(`/join?code=${code}`);
    await phone.getByLabel("Tên người chơi").fill("Tay cầm");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).click();
    await expect(phone.locator(".game-control-guide li")).toHaveText(
      await page.locator(".game-control-guide li").allTextContents(),
    );
    await page.getByText("Mời người chơi", { exact: true }).click();
    await page.screenshot({ path: info.outputPath("huong-dan-tv.png") });
    await phone.screenshot({ path: info.outputPath("huong-dan-tay-cam.png") });
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Bình chọn đấu trường" }),
    ).toBeVisible();
    await expect(page.locator(".host-invite")).not.toHaveAttribute("open");
    await phone.setViewportSize({ width: 667, height: 320 });
    const vote = phone.getByRole("button", { name: "Chọn", exact: true });
    await expect(vote).toBeInViewport({ ratio: 1 });
    expect(
      await phone.evaluate(() => document.documentElement.scrollHeight),
    ).toBeLessThanOrEqual(321);
    await phone.getByRole("button", { name: "Trái" }).tap();
    await phone.getByRole("button", { name: "Phải" }).tap();
    await phone.getByRole("button", { name: "Phải" }).tap();
    await expect(
      phone.getByRole("heading", { name: "Sông Băng" }),
    ).toBeVisible();
    await phone.getByRole("button", { name: "Chọn", exact: true }).tap();
    await expect(
      page.locator('.map-vote-grid article[data-map="Sông băng"]'),
    ).toContainText("1 phiếu");
    await expect(
      phone.getByRole("button", { name: "Đã chọn", exact: true }),
    ).toBeDisabled();
    await page.screenshot({ path: info.outputPath("binh-chon-tv.png") });
    await phone.screenshot({ path: info.outputPath("binh-chon-tay-cam.png") });
    await expect(
      page.getByRole("heading", { name: "Bản đồ được chọn" }),
    ).toBeVisible({ timeout: 12000 });
    await expect(page.locator(".map-vote-grid article")).toContainText(
      "Sông Băng",
    );
    await expect(page.locator("canvas")).toBeVisible();
    await expect(
      page.getByText(`Mã phòng ${code} · Mời`, { exact: true }),
    ).toBeVisible();
  } finally {
    await phone.close();
  }
});
