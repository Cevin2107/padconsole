import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { RoomView, World } from "../packages/shared/model";

test("Animal Football plays a 4v4 match through teams, stadium, replay and rematch", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(115000);
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors: string[] = [];
  for (const p of [page, phone])
    p.on("pageerror", (e) => errors.push(e.message));
  const shot = (p: typeof page, name: string) =>
    p.screenshot({
      path: info.outputPath(name + ".png"),
      animations: "disabled",
    });
  try {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code");
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Đội trưởng");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).click();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).click();
    for (let i = 2; i <= 8; i++) {
      await page.getByRole("button", { name: /Thêm bot/ }).click();
      await expect(page.locator(".chip")).toHaveCount(i);
    }
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Animal Football/ }).click();
    await page
      .getByRole("button", { name: "Xem hướng dẫn", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Tùy chỉnh trận", exact: true })
      .click();
    await expect(page.getByRole("heading", { name: "Chia đội" })).toBeVisible();
    await expect(page.locator(".football-team-grid article h2")).toHaveText([
      "Đội xanh · 4",
      "Đội đỏ · 4",
    ]);
    await expect(
      phone.getByRole("heading", { name: "Chọn đội" }),
    ).toBeVisible();
    await shot(page, "teams");
    await page
      .getByRole("button", { name: "Bình chọn sân", exact: true })
      .click();
    await expect(
      phone.locator('article[data-map="sunny-stadium"]'),
    ).toBeVisible();
    await phone.getByRole("button", { name: "Chọn", exact: true }).tap();
    await expect(
      page.locator('article[data-map="sunny-stadium"]'),
    ).toContainText("1 phiếu");
    await shot(page, "stadium-vote");
    await page
      .getByRole("button", { name: "Golden Goal", exact: true })
      .click({ timeout: 24000 });
    await page.getByRole("button", { name: "Ra sân", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Đội hình ra sân" }),
    ).toBeVisible();
    await shot(page, "lineup");
    await expect(phone.locator(".football-pad")).toBeVisible({
      timeout: 11000,
    });
    await expect(
      page.locator('canvas[data-football-renderer="3d"]'),
    ).toBeVisible();
    await shot(phone, "controller");
    const session = await phone.context().newCDPSession(phone);
    const coords = await Promise.all([
      phone.locator(".football-pad-grid .stick").boundingBox(),
      phone.locator(".football-sprint").boundingBox(),
    ]);
    const touches = coords.map((p, id) => ({
      id,
      x: p!.x + p!.width / 2,
      y: p!.y + p!.height / 2,
    }));
    await session.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: touches,
    });
    await expect(phone.locator(".football-sprint")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    touches[0].x += 46;
    await session.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: touches,
    });
    await expect(phone.locator(".stick-ring span")).not.toHaveCSS(
      "transform",
      "matrix(1, 0, 0, 1, 0, 0)",
    );
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(phone.locator(".football-sprint")).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(
      await phone.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    for (const [width, height] of [
      [1280, 720],
      [1920, 1080],
      [2560, 1440],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(page.locator(".football-score")).toBeVisible();
      await shot(page, "party-" + height);
    }
    await expect(page.locator(".football-callout[data-goal=true]")).toBeVisible(
      { timeout: 42000 },
    );
    await shot(page, "goal");
    await expect(page.locator(".football-callout")).toContainText("REPLAY", {
      timeout: 9000,
    });
    await shot(page, "replay");
    await expect(page.locator(".football-final-score")).toHaveText(
      /^(1 – 0|0 – 1)$/,
      { timeout: 10000 },
    );
    await shot(page, "result");
    await page.getByRole("button", { name: "Chơi lại", exact: true }).click();
    await expect(page.locator(".football-score > b")).toHaveText(["0", "0"]);
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});

test("scoreless regulation opens overtime and a charged goal wins it", async ({
  page,
  baseURL,
}, info) => {
  test.setTimeout(270000);
  const players: { id: number; socket: Socket }[] = [];
  let world: World | undefined;
  let room: RoomView | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith("42[")) return;
      const [event, body] = JSON.parse(payload.slice(2));
      if (event === "world") world = body;
      if (event === "room") room = body;
    }),
  );
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code");
    for (let i = 0; i < 2; i++) {
      const socket = io(baseURL!, {
        autoConnect: false,
        transports: ["websocket"],
      });
      const member = { id: -1, socket };
      players.push(member);
      await new Promise<void>((resolve, reject) => {
        socket.once("connect_error", reject);
        socket.once("problem", reject);
        socket.once("seat", ({ id }) => {
          member.id = id;
          socket.emit("ready", true);
          resolve();
        });
        socket
          .connect()
          .emit("hello", { role: "player", code, name: "Cầu thủ " + (i + 1) });
      });
    }
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Animal Football/ }).click();
    await page
      .getByRole("button", { name: "Xem hướng dẫn", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Tùy chỉnh trận", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Bình chọn sân", exact: true })
      .click();
    await expect(
      page.locator('article[data-map="sunny-stadium"]'),
    ).toBeVisible();
    players[0].socket.emit("mapVote", "sunny-stadium");
    await page
      .getByRole("button", { name: "Ra sân", exact: true })
      .click({ timeout: 23000 });
    await expect(page.locator(".football-score")).toContainText("GOLDEN GOAL", {
      timeout: 220000,
    });
    await page.screenshot({ path: info.outputPath("overtime.png") });
    const blue = players.find((p) => room?.football?.teams[p.id] === 0)!;
    const red = players.find((p) => p !== blue)!;
    let pressed = false;
    timer = setInterval(() => {
      const f = world?.football;
      if (!f || f.celebration) return;
      red.socket.emit("input", {
        x: 0,
        y: f.elapsed < 182 ? 1 : 0,
        action: false,
      });
      const p = world!.players.find((p) => p.id === blue.id)!;
      const b = f.balls[0],
        a = f.players[blue.id];
      if (!p || !b) return;
      if (b.owner === blue.id) {
        if (a.charge >= 0.68) pressed = false;
        else if (a.charge === 0 && p.x > f.x - 500) pressed = true;
        blue.socket.emit("input", {
          x: 1,
          y: 0,
          action: false,
          shoot: pressed,
        });
      } else {
        const dx = b.x - p.x,
          dy = b.y - p.y,
          d = Math.hypot(dx, dy) || 1;
        blue.socket.emit("input", { x: dx / d, y: dy / d, action: false });
      }
    }, 50);
    await expect
      .poll(() => world?.football?.players[blue.id].charge ?? 0, {
        timeout: 14000,
        intervals: [30, 60, 90],
      })
      .toBeGreaterThan(0.18);
    await page.screenshot({ path: info.outputPath("charged-shot.png") });
    await expect(page.locator(".football-final-score")).toHaveText("1 – 0", {
      timeout: 16000,
    });
  } finally {
    if (timer) clearInterval(timer);
    for (const p of players) p.socket.close();
  }
});

test("Bắt đầu adds an opponent for a single connected player before ready confirmation", async ({
  page,
  browser,
}, info) => {
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors: string[] = [];
  for (const p of [page, phone])
    p.on("pageerror", (e) => errors.push(e.message));
  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code");
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Tiền đạo");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Animal Football/ }).click();
    await page
      .getByRole("button", { name: "Xem hướng dẫn", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Tùy chỉnh trận", exact: true }),
    ).toBeDisabled();
    await page.screenshot({ path: info.outputPath("football-start.png") });
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(
      page.locator('canvas[data-football-renderer="3d"]'),
    ).toBeVisible();
    await expect(phone.locator(".football-pad")).toBeVisible();
    await expect(page.locator(".football-venue-caption")).toContainText(
      "2 cầu thủ",
    );
    await expect(page.locator(".football-match-state")).toHaveText(
      "Đang thi đấu",
    );
    await page.screenshot({ path: info.outputPath("football-stadium-3d.png") });
    expect(errors).toEqual([]);
  } finally {
    await phone.close();
  }
});
