import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { World } from "../packages/shared/model";

for (const chapter of ["town", "city"] as const)
test(`Animal Park runs ${chapter} with eight seats`, async ({ page, browser, baseURL }, info) => {
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  const peers: Socket[] = [];
  const peerIds = new Map<Socket, number>();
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
      peer.once("seat", ({ id }) => { peerIds.set(peer, id); peer.emit("ready", true); resolve(); });
      peer.connect();
    })));
    await expect(page.locator(".chip")).toHaveCount(8);
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Animal Park/ }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn", exact: true }).click();
    await expect(page.getByRole("region", { name: "Chọn màn Animal Park" })).toBeVisible();
    await expect(page.locator(".game-demo-video canvas")).toBeVisible();
    await page.getByRole("button", { name: "Xem trước tay cầm" }).click();
    await page.locator(".demo-pad-keys").getByRole("button", { name: "NHẢY", exact: true }).click();
    await expect(page.locator(".demo-pad-tip")).toContainText("Giữ để nhảy cao hơn");
    await page.getByRole("button", { name: "Ẩn tay cầm" }).click();
    await page.getByRole("button", { name: /Thành phố nhộn nhịp.*Quá tải/ }).click();
    await expect(page.getByRole("heading", { name: "Màn chơi · Thành phố nhộn nhịp" })).toBeVisible();
    await shot(page, "00-thanh-pho-chon-man");
    await page.getByRole("button", { name: /Thị trấn tí hon.*Giữ cổng/ }).click();
    await expect(page.getByRole("heading", { name: "Màn chơi · Thị trấn tí hon" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Giao hàng đúng chỗ/ })).toBeVisible();
    await shot(page, "00-thi-tran-chon-man");
    if (chapter === "city") await page.getByRole("button", { name: /Thành phố nhộn nhịp.*Quá tải/ }).click();
    const selection = page.getByRole("button", { name: chapter === "city" ? /Thang máy cả đội/ : /Cầu của tình bạn/ });
    await selection.click();
    await expect(selection).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".park-levels button")).toHaveCount(6);
    await shot(page, "01-chon-chuong-va-man");
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".count")).toBeVisible();
    await shot(page, "02-dem-nguoc");
    await expect(page.locator(".count")).toHaveCount(0);
    await expect(page.locator(".park-canvas")).toBeVisible();
    await expect(phone.locator(".park-pad")).toBeVisible();
    await expect.poll(() => world?.players.length).toBe(8);
    await expect.poll(() => world?.park?.world).toBe(chapter);
    await expect.poll(() => page.locator(".park-canvas").evaluate((canvas: HTMLCanvasElement) => {
      const pixels = canvas.getContext("2d")!.getImageData(114, 683, 28, 35).data;
      let ropePixels = 0;
      for (let i = 0; i < pixels.length; i += 4)
        if (pixels[i] === 255 && pixels[i + 1] === 212 && pixels[i + 2] === 107) ropePixels++;
      return ropePixels;
    })).toBeGreaterThan(30);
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
    if (chapter === "city") {
      await input.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [r] });
      await expect.poll(() => world?.players[0].x ?? 0, { intervals: [25] }).toBeGreaterThan(515);
      await input.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await expect.poll(() => world?.park?.liftLoads[1]).toBe(1);
      expect(world?.park?.liftClock[1] ?? 0).toBe(0);
      const board = () => {
        for (const peer of peers) {
          const p = world?.players.find(player => player.id === peerIds.get(peer));
          peer.emit("input", { x: (p?.x ?? 0) < 560 ? 1 : 0, y: 0, action: false });
        }
      };
      const timer = setInterval(board, 55);
      try {
        await expect.poll(() => world?.park?.liftLoads[1]).toBe(8);
        await expect.poll(() => world?.players[0].y ?? 705).toBeLessThan(545);
      } finally {
        clearInterval(timer);
        for (const peer of peers) peer.emit("input", { x: 0, y: 0, action: false });
      }
      await shot(page, "05-thang-may-dang-nang");
      return;
    }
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


test("Animal Park advances a player and a manually added cooperative bot", async ({ page, browser }, info) => {
  test.setTimeout(60000);
  const phone = await browser.newPage({ viewport: { width: 844, height: 390 }, hasTouch: true });
  let world: World | undefined;
  let firstKey: number | undefined;
  page.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload !== "string" || !payload.startsWith('42["world",')) return;
    world = JSON.parse(payload.slice(2))[1] as World;
    if (world.park?.index === 0) firstKey ??= world.park.keys[0]?.owner;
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
    await page.getByRole("button", { name: /Thị trấn tí hon.*Giữ cổng/ }).click({ timeout: 9000 });
    await page.getByRole("button", { name: /Cầu của tình bạn/ }).click({ timeout: 9000 });
    await expect(page.getByRole("region", { name: "Chọn màn Animal Park" })).toContainText("Cầu của tình bạn");
    await page.getByRole("button", { name: /Đồng cỏ Nắng.*Nhảy/ }).click({ timeout: 9000 });
    await page.getByRole("button", { name: /Qua lạch đầu tiên/ }).click({ timeout: 9000 });
    await page.screenshot({ path: info.outputPath("chon-map-tren-party.png") });
    await page.getByRole("button", { name: /Thêm bot/ }).first().click();
    await expect(page.locator(".chip")).toHaveCount(2);
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect.poll(() => world?.players.filter(p => p.bot).length).toBe(1);
    const controls = await phone.context().newCDPSession(phone);
    const right = (await phone.getByRole("button", { name: "Sang phải" }).boundingBox())!;
    const jump = (await phone.getByRole("button", { name: "NHẢY", exact: true }).boundingBox())!;
    const a = { id: 1, x: right.x + right.width / 2, y: right.y + right.height / 2 };
    const b = { id: 2, x: jump.x + jump.width / 2, y: jump.y + jump.height / 2 };
    await controls.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a] });
    await expect.poll(() => world?.players[0].x ?? 0, { intervals: [20] }).toBeGreaterThan(584);
    await controls.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [a, b] });
    await expect.poll(() => world?.park?.cleared, { timeout: 12000 }).toBe(1);
    await controls.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    expect(firstKey).toBe(1);
    await page.screenshot({ path: info.outputPath("bot-nhat-chia-khoa.png") });
    await expect.poll(() => world?.park?.index, { timeout: 10000 }).toBe(1);
    await expect(phone.locator(".park-pad-status")).toContainText("Vai kề vai");
  } finally {
    await phone.close();
  }
});

