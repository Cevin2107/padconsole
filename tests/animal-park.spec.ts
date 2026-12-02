import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { World } from "../packages/shared/model";

for (const chapter of ["town", "city"] as const)
test(`Animal Park runs ${chapter} with eight seats`, async ({ page, browser, baseURL }, info) => {
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const peers: Socket[] = [];
  let world: World | undefined;
  page.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload === "string" && payload.startsWith('42["world",')) world = JSON.parse(payload.slice(2))[1];
  }));
  const shot = (p: typeof page, label: string) => p.screenshot({ path: info.outputPath(label + ".png") });
  try {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    const code = new URL(await page.locator("code").innerText()).searchParams.get("code")!;
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Cáo đồng cỏ");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    await Promise.all(Array.from({ length: 7 }, (_, i) => new Promise<void>((resolve, reject) => {
      const peer = io(baseURL!, { autoConnect: false, forceNew: true, transports: ["websocket"] });
      peers.push(peer);
      peer.on("connect", () => peer.emit("hello", { role: "player", code, name: "Bạn " + i }));
      peer.once("problem", reject);
      peer.once("seat", () => { peer.emit("ready", true); resolve(); });
      peer.connect();
    })));
    await expect(page.locator(".chip")).toHaveCount(8);
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Animal Park/ }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn", exact: true }).click();
    await expect(phone.getByRole("region", { name: "Chọn màn Animal Park" })).toBeVisible();
    await phone.getByRole("button", { name: /Thành phố nhộn nhịp.*Quá tải/ }).click();
    await expect(phone.getByRole("heading", { name: "Màn chơi · Thành phố nhộn nhịp" })).toBeVisible();
    await shot(phone, "00-thanh-pho-chon-man");
    await phone.getByRole("button", { name: /Thị trấn tí hon.*Giữ cổng/ }).click();
    await expect(phone.getByRole("heading", { name: "Màn chơi · Thị trấn tí hon" })).toBeVisible();
    await expect(phone.getByRole("button", { name: /Giao hàng đúng chỗ/ })).toBeVisible();
    await shot(phone, "00-thi-tran-chon-man");
    if (chapter === "city") await phone.getByRole("button", { name: /Thành phố nhộn nhịp.*Quá tải/ }).click();
    const selection = phone.getByRole("button", { name: chapter === "city" ? /Thang máy quá tải/ : /Cầu của tình bạn/ });
    await selection.click();
    await expect(selection).toHaveAttribute("aria-pressed", "true");
    await expect(phone.locator(".park-levels button")).toHaveCount(6);
    await shot(page, "01-chon-chuong-va-man");
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".count")).toBeVisible();
    await shot(page, "02-dem-nguoc");
    await expect(page.locator(".count")).toHaveCount(0);
    await expect(page.locator(".park-canvas")).toBeVisible();
    await expect(phone.locator(".park-pad")).toBeVisible();
    await expect.poll(() => world?.players.length).toBe(8);
    await expect.poll(() => world?.park?.world).toBe(chapter);
    await shot(page, "03-tam-nguoi-1080p");
    await shot(phone, "04-tay-cam");
    const right = phone.getByRole("button", { name: "Sang phải" });
    const jump = phone.getByRole("button", { name: "NHẢY", exact: true });
    const center = async (locator: typeof right, id: number) => {
      const { x, y, width, height } = (await locator.boundingBox())!;
      return { id, x: x + width / 2, y: y + height / 2 };
    };
    const r = await center(right, 1), j = await center(jump, 2);
    const input = await phone.context().newCDPSession(phone);
    await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [r, j] });
    await expect.poll(() => world?.players[0].y ?? 705).toBeLessThan(665);
    await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    if (chapter === "city") return;
    await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [r] });
    await expect(page.getByText("Cùng thử lại!", { exact: true })).toBeVisible();
    await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await shot(page, "05-thu-lai");
    await expect.poll(() => world?.park?.tries).toBe(2);
    await page.setViewportSize({ width: 1280, height: 720 });
    await shot(page, "06-720p");
    await page.setViewportSize({ width: 2560, height: 1440 });
    await shot(page, "07-1440p");
  } finally {
    peers.forEach(p => p.disconnect());
    await phone.close();
  }
});


test("Animal Park starts with one phone and an automatic cooperative bot", async ({ page, browser }, info) => {
  test.setTimeout(60000);
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  let world: World | undefined;
  page.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload === "string" && payload.startsWith('42["world",')) world = JSON.parse(payload.slice(2))[1];
  }));
  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");
    const code = new URL(await page.locator("code").innerText()).searchParams.get("code")!;
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Cáo");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    const game = page.getByRole("button", { name: /^Animal Park/ });
    await expect(game.locator('.game-cover[src="/art/animal-park.svg"]')).toBeVisible();
    await expect.poll(() => game.locator("img").first().evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
    await page.screenshot({ path: info.outputPath("dashboard-animal-park.png") });
    await game.click();
    await page.getByRole("button", { name: "Xem hướng dẫn", exact: true }).click();
    await phone.getByRole("button", { name: /Thị trấn tí hon.*Giữ cổng/ }).click({ timeout: 9000 });
    await phone.getByRole("button", { name: /Cầu của tình bạn/ }).click({ timeout: 9000 });
    await expect(page.getByRole("region", { name: "Bản đồ Animal Park" })).toContainText("Cầu của tình bạn");
    await phone.getByRole("button", { name: /Đồng cỏ Nắng.*Nhảy/ }).click({ timeout: 9000 });
    await phone.getByRole("button", { name: /Qua lạch đầu tiên/ }).click({ timeout: 9000 });
    await phone.screenshot({ path: info.outputPath("chon-map-tren-tay-cam.png") });
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect.poll(() => world?.players.filter(p => p.bot).length).toBe(1);
    await expect.poll(() => world?.park?.keys[0].owner, { timeout: 20000 }).toBe(1);
    await page.screenshot({ path: info.outputPath("bot-nhat-chia-khoa.png") });
  } finally {
    await phone.close();
  }
});

