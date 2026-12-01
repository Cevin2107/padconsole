import { expect, test } from "@playwright/test";
import type { World } from "../packages/shared/model";

test("Symbol Survival runs a live 12-seat match, accepts phone controls and supports rematch", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(130_000);
  const phone = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
  });
  const errors: string[] = [];
  for (const p of [page, phone])
    p.on("pageerror", (e) => errors.push(e.message));
  let world: World | undefined;
  const captured = new Set<string>();
  const shots: Promise<unknown>[] = [];
  const shot = (name: string) => {
    if (captured.has(name)) return;
    captured.add(name);
    shots.push(page.screenshot({ path: info.outputPath(name + ".png") }));
  };
  let observe = false;
  page.on("websocket", (ws) =>
    ws.on("framereceived", ({ payload }) => {
      if (typeof payload !== "string" || !payload.startsWith('42["world",'))
        return;
      const packet = JSON.parse(payload.slice(2))[1] as World;
      if (!packet.symbol) return;
      world = packet;
      if (!observe || packet.done) return;
      const state = packet.symbol;
      if (state.phase === "move" && packet.t - state.at > 0.15)
        shot("03-symbol-reveal");
      if (
        state.phase === "move" &&
        packet.players.some((p) => p.alive && Math.hypot(p.vx, p.vy) > 2.4)
      )
        shot("04-running");
      if (state.phase === "warning" && state.until - packet.t < 0.65)
        shot("05-warning");
      if (
        state.phase === "collapse" &&
        packet.t - state.at > 0.34 &&
        packet.t - state.at < 0.52
      )
        shot("06-collapse");
      if (state.phase === "collapse" && packet.t - state.at > 0.92)
        shot("07-gaps");
      if (state.phase === "restoring" && packet.t - state.at > 0.34)
        shot("08-restoration");
      if (
        packet.players.some(
          (p) =>
            p.alive &&
            p.dash > 0.06 &&
            state.tiles.find(
              (tile) =>
                tile.x === Math.floor(p.x) && tile.y === Math.floor(p.y),
            )?.state === "missing",
        )
      )
        shot("09-dash-over-gap");
      if (
        Object.values(state.fighters).some(
          (f) =>
            f.swinging > 0 &&
            packet.t - f.swinging < 0.14 &&
            packet.t - f.struck < 0.14,
        ) ||
        (packet.players.some((p) => packet.t - p.hit < 0.14) &&
          Object.values(state.fighters).some(
            (f) => packet.t - f.swinging < 0.14,
          ))
      )
        shot("10-push");
      if (state.phase === "showdown" && packet.t - state.at > 0.3)
        shot("11-showdown");
    }),
  );
  try {
    await page.setViewportSize({ width: 1600, height: 900 });
    await page.goto("/");
    const code = new URL(
      await page.locator("code").innerText(),
    ).searchParams.get("code");
    await phone.goto("/join?code=" + code);
    await phone.getByLabel("Tên người chơi").fill("Scout");
    await phone.getByRole("button", { name: "Vào phòng", exact: true }).tap();
    await phone.getByRole("button", { name: "Sẵn sàng", exact: true }).tap();
    for (let i = 0; i < 11; i++)
      await page
        .getByRole("button", { name: /Thêm bot/i })
        .first()
        .click();
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Sàn Ký Hiệu/ }).click();
    await page.screenshot({ path: info.outputPath("01-catalog.png") });
    await page
      .getByRole("button", { name: "Xem hướng dẫn", exact: true })
      .click();
    await expect(page.locator(".symbol-deck-size")).toHaveText(
      "12 người · 40 ô khởi đầu (8 × 5)",
    );
    await page.getByLabel("Độ khó").selectOption("easy");
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(page.locator(".symbol-led-center")).toContainText(/^[123]$/);
    await page.screenshot({ path: info.outputPath("02-countdown.png") });
    observe = true;
    const pad = phone.locator(".symbol-pad");
    await expect(pad).toBeVisible({ timeout: 12_000 });
    await expect(pad.locator(".symbol-pad-info strong")).toHaveCount(0);
    await phone.screenshot({ path: info.outputPath("12-controller.png") });
    await expect.poll(() => world?.symbol?.phase).toBe("move");
    const push = phone.getByRole("button", { name: /^ĐẨY/ });
    const dash = phone.getByRole("button", { name: /^LƯỚT/ });
    await push.tap();
    await expect(push).toContainText(/\d\.\d s/);
    await dash.tap();
    await expect
      .poll(() => {
        const player = world?.players.find((p) => p.name === "Scout");
        return player ? world?.symbol?.fighters[player.id].dashes : undefined;
      })
      .toBe(1);
    await expect(page.locator(".symbol-podium")).toBeVisible({
      timeout: 100_000,
    });
    await page.screenshot({ path: info.outputPath("13-results.png") });
    observe = false;
    await Promise.all(shots);
    for (const phase of [
      "03-symbol-reveal",
      "04-running",
      "05-warning",
      "06-collapse",
      "07-gaps",
      "08-restoration",
    ])
      expect(captured.has(phase), phase).toBe(true);
    await expect(page.locator(".symbol-results .standing")).toHaveCount(12);
    expect(errors).toEqual([]);
    await page.getByRole("button", { name: "Chơi lại" }).click();
    await expect(page.getByLabel("Độ khó")).toHaveValue("easy");
  } finally {
    await phone.close();
  }
});
