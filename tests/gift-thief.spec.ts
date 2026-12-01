import { expect, test } from "@playwright/test";
import type { World } from "../packages/shared/model";

test("Gift Thief plays an eight-seat match on Chrome", async ({ page, browser }, info) => {
  test.setTimeout(220000);
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const errors: string[] = [];
  for (const p of [page, phone]) p.on("pageerror", e => errors.push(e.message));
  let world: World | undefined;
  page.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload === "string" && payload.startsWith('42["world",')) world = JSON.parse(payload.slice(2))[1];
  }));
  const shot = (p: typeof page, name: string) => p.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  try {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    const code = new URL(await page.locator("code").innerText()).searchParams.get("code")!;
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Cáo tuyết");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    for (let i = 0; i < 7; i++) await page.getByRole("button", { name: /Thêm bot/i }).first().click();
    await expect(page.locator(".chip")).toHaveCount(8);
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Gift Thief/ }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn", exact: true }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".gift-preview")).toHaveCount(6);
    await phone.getByRole("button", { name: "Chọn", exact: true }).tap();
    await expect(page.locator('article[data-map="christmas"]')).toContainText("1 phiếu");
    await shot(page, "01-map-vote");
    await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await expect(page.locator(".gift-ranking span")).not.toHaveCount(0);
    await expect(page.locator('canvas[data-gift-renderer="3d"]')).toBeVisible();
    await expect(phone.locator(".gift-pad")).toBeVisible();
    const joystick = await phone.locator(".gift-pad .stick").boundingBox();
    const dash = await phone.locator('button[data-action="sprint"]').boundingBox();
    const touch = await phone.context().newCDPSession(phone);
    const left = { id: 1, x: joystick!.x + joystick!.width / 2, y: joystick!.y + joystick!.height / 2 };
    const right = { id: 2, x: dash!.x + dash!.width / 2, y: dash!.y + dash!.height / 2 };
    await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [left, right] });
    await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...left, x: left.x + 45 }, right] });
    await expect(phone.locator(".stick-ring span")).not.toHaveCSS("transform", "none");
    await expect(phone.locator('button[data-action="sprint"]')).toHaveAttribute("aria-disabled", "true");
    await shot(phone, "02-controller");
    await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await expect(page.getByText("GO!", { exact: true })).toHaveCount(0);
    await shot(page, "03-eight-players");
    const milestones = (["pick", "deposit", "steal", "punch"] as const).map(async kind => {
      await expect.poll(() => world?.gift?.event?.kind, {
        timeout: 85000, intervals: [100],
      }).toBe(kind);
      await shot(page, "action-" + kind);
    });
    const actionShots = Promise.all(milestones);
    void actionShots.catch(() => {});
    await expect.poll(() => world?.players.some(p => p.score > 0), { timeout: 25000 }).toBe(true);
    await phone.reload();
    await expect(phone.locator(".gift-pad")).toBeVisible();
    await expect(phone.getByText("Cáo tuyết", { exact: true })).toBeVisible();
    await expect(page.locator(".gift-wave")).toContainText("Tiếp tế sau", { timeout: 22000 });
    await shot(page, "06-supply-warning");
    await expect(page.locator(".gift-wave")).toHaveText("Tiếp tế đợt 1 đã đến");
    await shot(page, "07-supply-drop");
    await actionShots;
    await expect(page.locator(".gift-rush")).toHaveText("FINAL RUSH!", { timeout: 100000 });
    await shot(page, "04-final-rush");
    await expect(page.locator(".gift-podium article")).toHaveCount(3, { timeout: 60000 });
    await shot(page, "05-results");
    await page.getByRole("button", { name: "Đổi bản đồ", exact: true }).click();
    await expect(page.locator(".gift-preview")).toHaveCount(6);
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});

