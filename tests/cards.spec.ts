import { test, expect, type Page } from "@playwright/test";
import { canDefend } from "../packages/cards/tan";
import { compareCards } from "../packages/cards/tien-len";

const titles = [
  "Poker Texas Hold’em",
  "Tiến lên miền Nam",
  "Tiến lên miền Bắc",
  "Tấn",
];
for (const title of titles) {
  test(
    title + " · TV, hai điện thoại và reconnect",
    async ({ page, browser }, info) => {
      const frames = new Map<Page, unknown[][]>();
      const errors: string[] = [];
      const watch = (client: Page) => {
        frames.set(client, []);
        client.on("pageerror", (error) => errors.push(error.message));
        client.on("websocket", (ws) =>
          ws.on("framereceived", ({ payload }) => {
            if (typeof payload === "string" && payload.startsWith("42[")) {
              frames.get(client)!.push(JSON.parse(payload.slice(2)));
            }
          }),
        );
      };
      watch(page);
      await page.setViewportSize({ width: 1440, height: 810 });
      await page.goto("/");
      const code = new URL(
        await page.locator("code").innerText(),
      ).searchParams.get("code");
      const players = await Promise.all([
        browser.newPage({
          viewport: { width: 390, height: 844 },
          hasTouch: true,
        }),
        browser.newPage({
          viewport: { width: 844, height: 390 },
          hasTouch: true,
        }),
      ]);
      const hand = (phone: Page) => phone.locator(".private-cards button");
      const cards = (phone: Page) =>
        hand(phone).evaluateAll((items) =>
          items.map((item) => Number((item as HTMLElement).dataset.cardId)),
        );
      const shot = (client: Page, name: string) =>
        client.screenshot({
          path: info.outputPath(name + ".png"),
          animations: "disabled",
        });
      try {
        for (const [id, phone] of players.entries()) {
          watch(phone);
          await phone.goto("/join?code=" + code);
          await phone.getByLabel("Tên người chơi").fill("Tay " + (id + 1));
          await phone
            .getByRole("button", { name: "Vào phòng", exact: true })
            .click();
          await phone
            .getByRole("button", { name: "Sẵn sàng", exact: true })
            .click();
        }
        await page
          .getByRole("button", { name: "Chọn game", exact: true })
          .click();
        await expect(page.getByLabel("Số ván")).toHaveCount(0);
        await expect(
          page.locator(".catalog-layout .game").first(),
        ).toContainText("Poker Texas Hold’em");
        await page
          .getByRole("button", { name: new RegExp("^" + title) })
          .click();
        await page.getByLabel("Số ván").fill("1");
        await page.getByLabel("Thời gian suy nghĩ").selectOption("0");
        await shot(page, "card-lobby");
        await page.getByRole("button", { name: "Mở bàn bài" }).click();
        await shot(page, "tutorial");
        await page
          .getByRole("button", { name: "Bắt đầu", exact: true })
          .click();
        await expect(page.getByText("Đang xáo và chia bài")).toBeVisible();
        await shot(page, "deal");
        const poker = title === titles[0],
          tan = title === titles[3];
        const count = poker ? 2 : tan ? 8 : 13;
        for (const phone of players)
          await expect(hand(phone)).toHaveCount(count);
        const initial = await Promise.all(players.map(cards));
        expect(new Set(initial.flat()).size).toBe(count * 2);
        await players[0].reload();
        await expect(hand(players[0])).toHaveCount(count);
        expect(await cards(players[0])).toEqual(initial[0]);
        await shot(page, poker ? "pre-flop" : "table");
        const table = page.locator(".card-table-center");
        await expect(table).toHaveCSS("overflow-y", "visible");
        expect(
          await table.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        ).toBe(true);
        await shot(players[0], "phone");
        const fullscreen = page.getByRole("button", {
          name: "Toàn màn hình",
          exact: true,
        });
        await fullscreen.click();
        await expect(
          page.getByRole("button", { name: "Thoát toàn màn hình" }),
        ).toBeVisible();
        await page.getByRole("button", { name: "Thoát toàn màn hình" }).click();
        const layout = await players[1]
          .locator(".card-phone")
          .evaluate((phone) => {
            const play = phone
              .querySelector(".card-phone-play")!
              .getBoundingClientRect();
            const controls = phone
              .querySelector(".card-phone-controls")!
              .getBoundingClientRect();
            return {
              across: controls.left >= play.right,
              fits: phone.scrollHeight <= innerHeight + 1,
            };
          });
        expect(layout).toEqual({ across: true, fits: true });
        await shot(players[1], "phone-landscape");
        const button = (phone: Page, name: string | RegExp) =>
          phone.getByRole("button", { name, exact: typeof name === "string" });
        const choose = (phone: Page, card: number) =>
          phone.locator(`[data-card-id="${card}"]`).tap();
        if (poker) {
          await button(players[0], /^Call /).tap();
          await button(players[1], "Check").tap();
          for (const stage of ["Flop", "Turn", "River"]) {
            await expect(
              page.getByRole("heading", { name: stage, exact: true }),
            ).toBeVisible();
            await shot(page, stage.toLowerCase());
            await button(players[1], "Check").tap();
            await button(players[0], "Check").tap();
          }
          await expect(
            page.getByRole("heading", { name: "Showdown" }),
          ).toBeVisible();
          await expect(page.locator(".card-table-center")).toHaveCount(0);
          await expect(
            page.locator(".card-scoreboard .playing-card"),
          ).toHaveCount(5);
          await shot(page, "showdown");
          await page.getByRole("button", { name: "Chơi lại" }).click();
          await expect(
            page.getByRole("button", { name: "Bắt đầu", exact: true }),
          ).toBeEnabled();
        } else if (tan) {
          const actor = (await players[0]
            .getByText("Đến lượt bạn", { exact: false })
            .count())
            ? 0
            : 1;
          const roomPayload = frames
            .get(page)!
            .filter(([event]) => event === "room")
            .at(-1)![1] as { cards: { tan: { trump: number } } };
          const trump = roomPayload.cards.tan.trump % 4;
          const defender = 1 - actor;
          const attack = initial[actor].find((card) =>
            initial[defender].some((reply) => canDefend(card, reply, trump)),
          );
          expect(attack).toBeDefined();
          await choose(players[actor], attack!);
          await button(players[actor], "Tấn bài").tap();
          const defense = initial[defender].find((reply) =>
            canDefend(attack!, reply, trump),
          )!;
          await choose(players[defender], defense);
          await players[defender].locator("[data-slot]").tap();
          await button(players[defender], "Xác nhận đỡ").tap();
          await expect(page.locator(".tan-slot")).toHaveText(/· Đã đỡ/);
          await shot(page, "defended");
          await shot(players[defender], "phone-defense");
          await button(players[actor], "Không tấn thêm").tap();
          await expect(page.locator(".tan-slot")).toHaveCount(0);
          await expect(hand(players[defender])).toHaveCount(8);
          const nextHands = await Promise.all(players.map(cards));
          const nextAttack = nextHands[defender].find((card) =>
            nextHands[actor].some((reply) => canDefend(card, reply, trump)),
          );
          if (nextAttack !== undefined) {
            await choose(players[defender], nextAttack);
            await button(players[defender], "Tấn bài").tap();
            const reply = nextHands[actor].find((card) =>
              canDefend(nextAttack, card, trump),
            )!;
            const controller = players[actor];
            const source = controller.locator(`[data-card-id="${reply}"]`);
            const slot = controller.locator("[data-slot]");
            await expect(slot).toBeVisible();
            await source.scrollIntoViewIfNeeded();
            const [from, to] = await Promise.all([
              source.boundingBox(),
              slot.boundingBox(),
            ]);
            await controller.mouse.move(
              from!.x + from!.width / 2,
              from!.y + from!.height / 2,
            );
            await controller.mouse.down();
            await controller.mouse.move(
              to!.x + to!.width / 2,
              to!.y + to!.height / 2,
              { steps: 6 },
            );
            await controller.mouse.up();
            await expect(page.locator(".tan-slot")).toHaveText(/· Đã đỡ/);
          }
        } else {
          const low = initial.flat().sort(compareCards)[0],
            actor = initial[0].includes(low) ? 0 : 1;
          await choose(players[actor], low);
          await button(players[actor], "Đánh bài").tap();
          await expect(page.locator(".public-cards .playing-card")).toHaveCount(
            1,
          );
          await shot(page, "first-play");
          await button(players[1 - actor], "Bỏ lượt").tap();
          await expect(
            page.getByRole("heading", { name: "Vòng mới" }),
          ).toBeVisible();
        }
        expect(frames.get(page)!.some(([event]) => event === "cardHand")).toBe(
          false,
        );
        for (let i = 0; i < players.length; i++) {
          const first = frames
            .get(players[i])!
            .find(([event]) => event === "cardHand")![1] as { cards: number[] };
          expect([...first.cards].sort()).toEqual([...initial[i]].sort());
        }
        expect(errors).toEqual([]);
      } finally {
        await Promise.all(players.map((phone) => phone.close()));
      }
    },
  );
}
