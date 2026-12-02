import { expect, test } from "@playwright/test";

const title = /^Animal Kart Racing/;
async function startKart(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "Chọn game", exact: true }).click();
  await page.getByRole("button", { name: title }).click();
  await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
  await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Bình chọn đường đua" }),
  ).toBeVisible();
}

test("two browser drivers vote and use the landscape controller", async ({
  page,
  browser,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  const code = new URL(await page.locator("code").innerText()).searchParams.get(
    "code",
  );
  const players = await Promise.all([
    browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true }),
    browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true }),
  ]);
  const errors: string[] = [];
  for (const client of [page, ...players])
    client.on("pageerror", (e) => errors.push(e.message));
  try {
    for (const [i, phone] of players.entries()) {
      await phone.goto("/join?code=" + code);
      await phone.getByLabel("Tên người chơi").fill("Tay đua " + (i + 1));
      await phone
        .getByRole("button", { name: "Vào phòng", exact: true })
        .click();
      await phone
        .getByRole("button", { name: "Sẵn sàng", exact: true })
        .click();
    }
    await startKart(page);
    for (const phone of players) {
      for (
        let i = 0;
        i < 8 &&
        !(await phone.getByRole("heading", { name: "Neon City" }).isVisible());
        i++
      ) {
        await phone.getByRole("button", { name: "Phải" }).tap();
      }
      await phone.getByRole("button", { name: "Chọn", exact: true }).tap();
    }
    await expect(
      page.getByText("2/2 đã bình chọn", { exact: false }),
    ).toBeVisible();
    await expect(
      page.locator(".map-vote-grid article").filter({ hasText: "Neon City" }),
    ).toContainText("2 phiếu");
    await page.screenshot({ path: info.outputPath("map-vote.png") });

    await expect(page.locator(".kart-hud")).toContainText("Neon City", {
      timeout: 15000,
    });
    const phone = players[0];
    await expect(
      phone.getByRole("button", { name: "GAS", exact: true }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.locator(".count")).toHaveCount(0, { timeout: 7000 });
    const devtools = await phone.context().newCDPSession(phone);
    const gas = phone.getByRole("button", { name: "GAS", exact: true });
    const turn = phone.getByRole("button", { name: "▶", exact: true });
    const points = await Promise.all([gas.boundingBox(), turn.boundingBox()]);
    await devtools.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points.map((box, id) => ({
        x: box!.x + box!.width / 2,
        y: box!.y + box!.height / 2,
        id,
      })),
    });
    await expect(gas).toHaveAttribute("aria-pressed", "true");
    await expect(turn).toHaveAttribute("aria-pressed", "true");
    await devtools.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(gas).toHaveAttribute("aria-pressed", "false");
    await phone.getByLabel("Tự tăng ga").check();
    await expect(phone.locator(".kart-pad-stats")).not.toContainText("0 km/h");
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await expect(page.locator(".kart-race-clock")).toContainText(/[3-9]s/, {
      timeout: 8000,
    });
    await page.screenshot({ path: info.outputPath("neon-party.png") });
    await phone.screenshot({ path: info.outputPath("kart-controller.png") });
    await expect(page.getByText("SẤM SÉT", { exact: true })).toBeVisible({ timeout: 12000 });
    await page.screenshot({ path: info.outputPath("neon-random-event.png") });
    await phone.getByLabel("Tự tăng ga").uncheck();
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(players.map((phone) => phone.close()));
  }
});

test("bot race runs through finish and rematch", async ({ page }, info) => {
  test.setTimeout(300000);
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  for (let i = 1; i <= 2; i++) {
    await page.getByRole("button", { name: /Thêm bot/ }).click();
    await expect(page.locator(".chip")).toHaveCount(i);
  }
  await startKart(page);

  await expect(page.locator(".kart-hud li")).toHaveCount(2, { timeout: 15000 });
  await expect(
    page.getByRole("button", { name: "Chơi lại", exact: true }),
  ).toBeVisible({ timeout: 265000 });
  await expect(page.locator(".kart-podium [data-first=true]")).toContainText(
    "#1",
  );
  await expect(
    page.getByRole("button", { name: "Đổi bản đồ", exact: true }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("kart-results.png") });
  await page.getByRole("button", { name: "Chơi lại", exact: true }).click();
  await expect(page.locator(".kart-hud li")).toHaveCount(2);
  // Restarting with a new map is available from the results screen.
  await expect(page.locator(".kart-race-clock")).toContainText("0s");
});

test("twelve players only vote for compatible tracks", async ({
  page,
}, info) => {
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto("/");
  for (let i = 1; i <= 12; i++) {
    await page.getByRole("button", { name: /Thêm bot/ }).click();
    await expect(page.locator(".chip")).toHaveCount(i);
  }
  await startKart(page);
  await expect(page.locator(".map-vote-grid article h2")).toHaveText([
    "Neon City",
    "Volcano Island",
    "Rainbow Speedway",
  ]);

  await expect(page.locator(".kart-hud li")).toHaveCount(12, { timeout: 15000 });
  await expect(page.locator(".count")).toHaveCount(0, { timeout: 7000 });
  await expect(page.locator(".kart-race-clock")).toContainText(/[3-9]s/, {
    timeout: 8000,
  });
  await page.screenshot({ path: info.outputPath("twelve-drivers.png") });
});
