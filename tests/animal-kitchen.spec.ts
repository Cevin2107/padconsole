import { expect, test, type Page } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { Station } from "../games/animal-kitchen";
import {
  kitchenProjection,
  type StationKind,
} from "../games/animal-kitchen/config";
import type { World } from "../packages/shared/model";

test.use({ actionTimeout: 9000 });

async function join(baseURL: string, code: string, name: string, clients: Socket[]) {
  const socket = io(baseURL, { forceNew: true, autoConnect: false, transports: ["websocket"] });
  clients.push(socket);
  return new Promise<{ id: number; socket: Socket }>((resolve, reject) => {
    socket.once("problem", reject);
    socket.once("seat", ({ id }) => {
      socket.emit("ready", true);
      resolve({ id, socket });
    });
    socket.on("connect", () => socket.emit("hello", { role: "player", code, name }));
    socket.connect();
  });
}

async function start(page: Page, count: number, mode = "Cùng vào bếp") {
  await expect(page.locator(".chip")).toHaveCount(count);
  await page.getByRole("button", { name: "Chọn game", exact: true }).click();
  await page.getByRole("button", { name: /^Animal Kitchen/ }).click();
  await page.getByRole("button", { name: "Xem hướng dẫn", exact: true }).click();
  await page.getByRole("button", { name: new RegExp("^" + mode) }).click();
  await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Bình chọn căn bếp" })).toBeVisible();
}

function frames(page: Page) {
  let last: World | undefined;
  page.on("websocket", ws => ws.on("framereceived", ({ payload }) => {
    if (typeof payload === "string" && payload.startsWith('42["world",')) last = JSON.parse(payload.slice(2))[1] as World;
  }));
  return () => last;
}

test("four chefs vote, practice and complete the live cooking flow with a multitouch controller", async ({
  page,
  browser,
  baseURL,
}, info) => {
  test.setTimeout(145000);
  const latest = frames(page);
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const clients: Socket[] = [];
  const errors: string[] = [];
  for (const target of [page, phone])
    target.on("pageerror", (e) => errors.push(e.message));
  const shot = (target: Page, name: string) =>
    target.screenshot({
      path: info.outputPath(name + ".png"),
      animations: "disabled",
    });
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  try {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code")!;
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Bếp trưởng");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    const chef = await join(baseURL!, code, "Mèo mướp", clients);
    await join(baseURL!, code, "Gấu nâu", clients);
    await join(baseURL!, code, "Thỏ tuyết", clients);
    await start(page, 4);
    await phone.getByRole("button", { name: "Chọn", exact: true }).tap();
    await expect(
      page.locator('article[data-map="little-bistro"]'),
    ).toContainText("1 phiếu");
    await shot(page, "vote-1080p");
    await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await expect(page.getByRole("heading", { name: "Thực đơn" })).toBeVisible();
    await shot(page, "recipe-1080p");
    await page.getByRole("button", { name: "Tập nấu không tính điểm" }).click();
    await expect(phone.locator(".kitchen-pad")).toBeVisible();
    const touch = await phone.context().newCDPSession(phone);
    const coords = await Promise.all([
      phone.locator(".kitchen-pad .stick").boundingBox(),
      phone.locator('[data-key="kitchenWork"]').boundingBox(),
    ]);
    const points = coords.map((box, id) => ({
      id,
      x: box!.x + box!.width * (id ? 0.5 : 0.72),
      y: box!.y + box!.height / 2,
    }));
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: points,
    });
    await expect(phone.locator('[data-key="kitchenWork"]')).toHaveAttribute(
      "data-pressed",
      "true",
    );
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ ...points[0], x: points[0].x + 35 }, points[1]],
    });
    await expect(phone.locator(".stick-ring span")).not.toHaveCSS(
      "transform",
      "none",
    );
    const fullscreen = await phone
      .locator(".controller-fullscreen")
      .boundingBox();
    const pickButton = await phone.locator('[data-key="action"]').boundingBox();
    if (fullscreen && pickButton)
      expect(fullscreen.y + fullscreen.height).toBeLessThanOrEqual(
        pickButton.y,
      );
    await shot(phone, "phone-multitouch");
    await touch.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(phone.locator('[data-key="kitchenWork"]')).toHaveAttribute(
      "data-pressed",
      "false",
    );
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Kết thúc tập" }).click();
    await page.getByRole("button", { name: "Vào bếp", exact: true }).click();
    await expect(page.locator(".kitchen-ticket")).toHaveCount(2);
    await expect(phone.locator(".kitchen-pad")).toBeVisible();
    await expect(page.locator(".kitchen-stage-overlay")).toHaveCount(0);
    await shot(page, "four-chefs-1080p");

    const room = () => latest()!.kitchen!.kitchens[0];
    const player = () => latest()!.players.find((p) => p.id === chef.id)!;
    const hand = () => latest()!.kitchen!.chefs[chef.id].item;
    const controls = { x: 0, y: 0, action: false, kitchenWork: false };
    const send = () => chef.socket.emit("input", controls);
    const aimScreen = (dx: number, dy: number, strength: number) => {
      const x = dx * kitchenProjection.sx + dy * kitchenProjection.skew;
      const y = dy * kitchenProjection.sy;
      const length = Math.hypot(x, y) || 1;
      controls.x = (x / length) * strength;
      controls.y = (y / length) * strength;
    };
    heartbeat = setInterval(send, 87);
    async function move(x: number, y: number) {
      await expect
        .poll(
          () => {
            const p = player();
            const dx = x - p.x,
              dy = y - p.y;
            const distance = Math.hypot(dx, dy);
            aimScreen(dx, dy, Math.min(1, distance / 39));
            return distance;
          },
          { timeout: 8000, intervals: [50] },
        )
        .toBeLessThan(6);
      controls.x = controls.y = 0;
      send();
    }
    async function stand(kind: StationKind, via?: () => Promise<void>) {
      const index = room().stations.findIndex((s) => s.kind === kind);
      const station = () => room().stations[index] as Station;
      await via?.();
      const s = station();
      const side = s.y < 100 ? 1 : -1;
      await move(s.x, s.y + side * 80);
      await move(s.x, s.y + side * 62);
      let stable = 0;
      await expect
        .poll(
          () => {
            const p = player();
            const dx = s.x - p.x,
              dy = s.y - p.y;
            const distance = Math.hypot(dx, dy);
            aimScreen(dx, dy, 0.21);
            const aiming =
              (p.fx * dx) / distance + (p.fy * dy) / distance > 0.88;
            stable =
              aiming && latest()!.kitchen!.chefs[chef.id].focus === index
                ? stable + 1
                : 0;
            return { kind, stable };
          },
          { timeout: 8500, intervals: [60] },
        )
        .toEqual({ kind, stable: 3 });
      return station;
    }
    async function pick() {
      controls.action = true;
      send();
      await new Promise((resolve) => setTimeout(resolve, 75));
      controls.action = false;
      send();
    }
    const top = () => move(player().x, 118);
    const bottom = () => move(player().x, 412);
    const cross = async (y: number) => {
      await move(60, player().y);
      await move(60, y);
    };

    await stand("lettuce", top);
    await pick();
    await expect.poll(() => hand()?.kind).toBe("lettuce");
    const board = await stand("board", top);
    await pick();
    controls.kitchenWork = true;
    await expect.poll(() => board().progress ?? 0).toBeGreaterThan(0.2);
    await shot(page, "chopping-1080p");
    await expect.poll(() => board().item).toMatchObject({ stage: "cut" });
    controls.kitchenWork = false;
    await pick();
    await stand("assembly", () => cross(412));
    await pick();
    await stand("plate", bottom);
    await pick();
    await expect.poll(() => hand()?.kind).toBe("plate");
    const assembly = await stand("assembly", bottom);
    await pick();
    await expect.poll(() => assembly().item).toBeUndefined();
    await shot(page, "plating-1080p");
    await stand("serve", bottom);
    await pick();
    await expect.poll(() => room().stats.served).toBe(1);
    await stand("dirty", bottom);
    await expect.poll(() => room().plates.length).toBe(1);
    await pick();
    const sink = await stand("sink", bottom);
    await pick();
    controls.kitchenWork = true;
    await expect.poll(() => sink().item).toMatchObject({ dirty: false });
    controls.kitchenWork = false;
    await shot(page, "dishwashing-1080p");

    await stand("mushroom", () => cross(118));
    await pick();
    const secondBoard = await stand("board", top);
    await pick();
    controls.kitchenWork = true;
    await expect.poll(() => secondBoard().item).toMatchObject({ stage: "cut" });
    controls.kitchenWork = false;
    await pick();
    const stove = await stand("stove", top);
    await pick();
    await expect.poll(() => stove().progress ?? 0).toBeGreaterThan(1);
    await shot(page, "cooking-1080p");
    await expect
      .poll(stove, { timeout: 24000 })
      .toMatchObject({ fire: expect.any(Number), item: { stage: "burnt" } });
    await shot(page, "fire-1080p");
    await stand("extinguisher", top);
    await pick();
    await stand("stove", top);
    controls.kitchenWork = true;
    await expect.poll(() => stove().fire).toBeUndefined();
    expect(errors).toEqual([]);
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    clients.forEach((socket) => socket.disconnect());
    await phone.close();
  }
});

test("eight chefs play Garden Lodge across three TV sizes and see the endless result", async ({ page, baseURL }, info) => {
  test.setTimeout(175000);
  const latest = frames(page);
  const clients: Socket[] = [];
  const shot = (name: string) => page.screenshot({ path: info.outputPath(name + ".png"), animations: "disabled" });
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    const code = new URL(await page.locator("code").innerText()).searchParams.get("code")!;
    const chefs = [];
    for (let i = 0; i < 8; i++) chefs.push(await join(baseURL!, code, "Đầu bếp " + (i + 1), clients));
    await start(page, 8, "Vô tận");
    chefs[0].socket.emit("mapVote", "garden-lodge");
    await expect(page.locator('article[data-map="garden-lodge"]')).toContainText("1 phiếu");
    await page.getByRole("button", { name: "Kết thúc bình chọn" }).click();
    await page.getByRole("button", { name: "Vào bếp", exact: true }).click();
    await expect.poll(() => latest()?.t ?? 0).toBeGreaterThan(1);
    expect(latest()?.players).toHaveLength(8);
    for (const [width, height] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
      await page.setViewportSize({ width, height });
      await expect(page.locator(".kitchen-stage canvas").first()).toBeVisible();
      expect(await page.locator(".kitchen-stage").evaluate(e => e.clientWidth === innerWidth && e.scrollWidth <= e.clientWidth)).toBe(true);
      await shot("eight-chefs-" + height + "p");
    }
    const rail = () => latest()!.kitchen!.kitchens[0].rail!;
    await expect(page.getByText("Bàn trung chuyển sắp di chuyển")).toBeVisible({ timeout: 27000 });
    await expect.poll(() => latest()!.kitchen!.kitchens[0].stations[rail().index].x, { timeout: 9000 }).toBeGreaterThan(rail().home + 50);
    await shot("moving-counter-1440p");
    await expect(page.getByRole("heading", { name: "Bữa tiệc đã hoàn tất!" })).toBeVisible({ timeout: 125000 });
    await shot("result-1440p");
    await page.getByRole("button", { name: "Chơi lại", exact: true }).click();
    await expect(page.getByText("Lỡ 0/5 đơn")).toBeVisible();
    await expect(page.locator(".kitchen-ticket")).toHaveCount(2);
  } finally {
    clients.forEach(socket => socket.disconnect());
  }
});
