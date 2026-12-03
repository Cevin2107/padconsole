import { expect, test } from "@playwright/test";
import { games, playableGameIds } from "../packages/shared/registry";

test("suggests a role and lets either device switch, validate a code and choose an avatar", async ({
  browser,
  page,
}, info) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await page.goto("/");
  const join = new URL(await page.locator("code").innerText());
  const code = join.searchParams.get("code")!;
  await page.getByRole("link", { name: "Chuyển sang tay cầm" }).click();
  await expect(page.getByRole("textbox", { name: "Mã phòng" })).toBeVisible();
  await page.getByRole("link", { name: "Chuyển sang máy tính" }).click();
  await expect(page.locator("code")).toContainText(code);

  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
  });
  try {
    await phone.goto(join.origin);
    await expect(phone).toHaveURL(/\/join$/);
    await phone.getByRole("link", { name: "Chuyển sang máy tính" }).click();
    await expect(phone.locator("code")).toBeVisible();
    await phone.getByRole("link", { name: "Chuyển sang tay cầm" }).click();

    const roomCode = phone.getByRole("textbox", { name: "Mã phòng" });
    await roomCode.fill("IIIII");
    await expect(phone.locator(".room-code")).toHaveAttribute(
      "data-status",
      "missing",
    );
    await expect(phone.getByLabel("Tên người chơi")).toHaveCount(0);
    await roomCode.fill(code.toLowerCase());
    await expect(phone.locator(".room-code")).toHaveAttribute(
      "data-status",
      "found",
    );
    await expect(phone.locator(".room-code-cell")).toHaveCount(5);
    await phone.getByLabel("Tên người chơi").fill("Tay cầm mới");
    await phone.getByRole("radio", { name: "Hổ", exact: true }).check();
    await phone.getByRole("button", { name: "Vào phòng" }).click();
    const player = page.locator(".chip").filter({ hasText: "Tay cầm mới" });
    await expect(player.locator(".arena-avatar")).toHaveAttribute(
      "style",
      /--avatar-row: 11\./,
    );
    await expect(player.getByText(/^\d+ ms · (Tốt|Vừa|Chậm)$/)).toBeVisible();
    await page.getByRole("button", { name: "Mời Tay cầm mới ra khỏi phòng" }).click();
    await expect(phone.getByText("Chủ phòng đã mời bạn ra khỏi phòng.")).toBeVisible();
    await expect(player).toHaveCount(0);
    await phone.getByRole("button", { name: "Vào phòng" }).click();
    await expect(player).toBeVisible();
    await phone.getByRole("button", { name: "Rời phòng" }).click();
    await expect(phone.getByText("Bạn đã rời phòng.")).toBeVisible();
    await expect(player).toHaveCount(0);
    await phone.reload();
    await expect(phone.getByRole("textbox", { name: "Mã phòng" })).toBeVisible();
    await expect(player).toHaveCount(0);
    await phone.getByRole("textbox", { name: "Mã phòng" }).fill(code);
    await phone.getByRole("button", { name: "Vào phòng" }).click();
    await page.getByRole("button", { name: "Chọn game" }).click();
    const miniGames = page.locator(".catalog-layout .game:not(.game-card-table) > strong");
    const titles = playableGameIds.map((id) => games[id].title);
    await expect(miniGames).toHaveText(titles);
    const search = page.getByRole("searchbox", { name: "Tìm game" });
    await page.getByRole("button", { name: "Trò chơi bài", exact: true }).click();
    await search.fill("tien len");
    await expect(page.locator(".game-card-table > strong")).toHaveText([
      "Tiến lên miền Nam",
      "Tiến lên miền Bắc",
    ]);
    await expect(miniGames).toHaveCount(0);
    await search.fill("khong-co-game-nay");
    await expect(page.getByText("Không tìm thấy trò chơi phù hợp.")).toBeVisible();
    await page.getByRole("button", { name: "Xóa bộ lọc" }).click();
    await expect(miniGames).toHaveText(titles);
    await page.screenshot({ path: info.outputPath("game-catalog.png"), animations: "disabled" });
    await page.getByRole("button", { name: "Thêm bot" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /Đã thêm Bot/ }),
    ).toBeVisible();
    await expect(miniGames).toHaveText(titles);
    await expect(phone.getByRole("dialog", { name: "Xoay ngang điện thoại" })).toBeVisible();
    await phone.setViewportSize({ width: 844, height: 390 });
    await phone.getByRole("dialog", { name: "Mở rộng tay cầm" })
      .getByRole("button", { name: "Đóng", exact: true }).click();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator("canvas")).toBeVisible({ timeout: 15000 });
    await expect(phone.getByRole("button", { name: "Rời phòng" })).toHaveCount(0);
  } finally {
    await phone.close();
  }
});
