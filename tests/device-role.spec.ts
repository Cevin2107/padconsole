import { expect, test } from "@playwright/test";

test("suggests a role and lets either device switch, validate a code and choose an avatar", async ({
  browser,
  page,
}) => {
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
    await page.getByRole("button", { name: "Chọn game" }).click();
    const miniGames = page.locator(".catalog-layout .game strong");
    await expect(miniGames).toHaveText(["Sumo Battle", "Color Rush"]);
    await page.getByRole("button", { name: "Thêm bot" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /Đã thêm Bot/ }),
    ).toBeVisible();
    await expect(miniGames).toHaveText(["Sumo Battle", "Color Rush"]);
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator("canvas")).toBeVisible();
  } finally {
    await phone.close();
  }
});
