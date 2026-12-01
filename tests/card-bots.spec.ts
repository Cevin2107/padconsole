import { expect, test } from "@playwright/test";

for (const [game, bots, handSize] of [
  ["Poker Texas Hold’em", 1, 2],
  ["Poker Texas Hold’em", 3, 2],
  ["Poker Texas Hold’em", 9, 2],
  ["Tiến lên miền Nam", 3, 13],
  ["Tiến lên miền Bắc", 3, 13],
  ["Tấn", 3, 8],
] as const) {
  test(`${game} opens and deals with one human and ${bots} bot(s)`, async ({
    page,
    browser,
  }) => {
    await page.setViewportSize({ width: 1440, height: 810 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code");
    const phone = await browser.newPage({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    try {
      await phone.goto(`/join?code=${code}`);
      await phone.getByLabel("Tên người chơi").fill("Người chơi");
      await phone
        .getByRole("button", { name: "Vào phòng", exact: true })
        .click();
      await phone
        .getByRole("button", { name: "Sẵn sàng", exact: true })
        .click();
      for (let seat = 2; seat <= bots + 1; seat++) {
        await page.getByRole("button", { name: "Thêm bot" }).click();
        await expect(page.locator(".roster .chip")).toHaveCount(seat);
      }
      await page
        .getByRole("button", { name: "Chọn game", exact: true })
        .click();
      const cardTab = page.getByRole("button", {
        name: "Tú lơ khơ",
        exact: true,
      });
      if (await cardTab.isVisible()) await cardTab.click();
      await page.getByRole("button", { name: new RegExp(`^${game}`) }).click();
      await page.getByLabel("Thời gian suy nghĩ").selectOption("0");
      await page.getByRole("button", { name: "Mở bàn bài" }).click();
      await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
      await expect(phone.locator(".private-cards button")).toHaveCount(
        handSize,
      );
      if (bots === 9) {
        await expect(page.locator(".card-seat")).toHaveCount(10);
        const center = page.locator(".card-table-center");
        await expect(center).toHaveCSS("overflow-y", "visible");
        expect(
          await center.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        ).toBe(true);
      }
      if (bots === 1) {
        await phone.getByRole("button", { name: /^Call / }).click();
        await expect(
          page.getByRole("list", { name: "Nước đi gần nhất" }),
        ).toContainText("Bot 2");
      }
    } finally {
      await phone.close();
    }
  });
}
