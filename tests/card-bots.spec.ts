import { expect, test } from "@playwright/test";

test("opens a card table with one human and one bot and plays a bot turn without a clock", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  const code = new URL(await page.locator("code").innerText()).searchParams.get(
    "code",
  );
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await phone.goto(`/join?code=${code}`);
    await phone.getByLabel("Tên người chơi").fill("Người chơi");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).click();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
    await page.getByRole("button", { name: "Thêm bot" }).click();
    await expect(page.locator(".roster .chip")).toHaveCount(2);
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    const cardTab = page.getByRole("button", {
      name: "Tú lơ khơ",
      exact: true,
    });
    if (await cardTab.isVisible()) await cardTab.click();
    await page.getByRole("button", { name: /^Poker Texas Hold’em/ }).click();
    await page.getByLabel("Thời gian suy nghĩ").selectOption("0");
    await page.getByRole("button", { name: "Mở bàn bài" }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(phone.locator(".private-cards button")).toHaveCount(2);
    await phone.getByRole("button", { name: /^Call / }).click();
    await expect(
      page.getByRole("list", { name: "Nước đi gần nhất" }),
    ).toContainText("Bot 2");
  } finally {
    await phone.close();
  }
});
