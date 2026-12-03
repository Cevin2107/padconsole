import { expect, test, type Page } from "@playwright/test";
import { io } from "socket.io-client";
import { cardCatalog } from "../packages/cards/catalog";
import { games, playableGameIds } from "../packages/shared/registry";
import type { RoomView } from "../packages/shared/model";

const catalog = [
  // Bird Count uses a dedicated view and two-button controller covered by bird-count.spec.ts.
  ...playableGameIds.filter((id) => id !== "bird-count").map((id) => ({ id, title: games[id].title, card: false })),
  ...Object.entries(cardCatalog).map(([id, game]) => ({
    id,
    title: game.title,
    card: true,
  })),
];
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

for (const game of catalog) {
  test(
    game.title + " shares the host controls and fits the phone viewport",
    async ({ page, browser, baseURL }, info) => {
      const phone = await browser.newPage({
        viewport: { width: 844, height: 390 },
        hasTouch: true,
      });
      const peer = io(baseURL!, { autoConnect: false, forceNew: true });
      const errors: string[] = [];
      for (const client of [page, phone])
        client.on("pageerror", (e) => errors.push(e.message));
      let room: RoomView | undefined;
      page.on("websocket", (ws) =>
        ws.on("framereceived", ({ payload }) => {
          if (typeof payload === "string" && payload.startsWith('42["room",'))
            room = JSON.parse(payload.slice(2))[1];
        }),
      );
      const shot = (target: Page, name: string) =>
        target.screenshot({
          path: info.outputPath(name + ".png"),
          animations: "disabled",
        });
      try {
        if (!game.card) {
          await page.addInitScript(() => {
            const start = AudioBufferSourceNode.prototype.start;
            AudioBufferSourceNode.prototype.start = function (...args) {
              document.documentElement.dataset.samplePlayed = "true";
              start.apply(this, args);
            };
          });
        }
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.goto("/?mode=host");
        const code = new URL(
          await page.locator("code").innerText(),
        ).searchParams.get("code")!;
        if (game.id === "crown-capture") {
          await shot(page, "01-lobby");
          await button(page, "Cài đặt").click();
          await expect(
            page.getByRole("dialog", { name: "Cài đặt" }),
          ).toBeVisible();
          const volume = page.getByRole("slider", { name: /Âm lượng chung/ });
          await volume.focus({ timeout: 5000 });
          await page.keyboard.press("Home");
          await expect(volume).toHaveValue("0");
          await shot(page, "02-settings");
          await page.keyboard.press("End");
          await expect(volume).toHaveValue("1");
          await button(page, "Đóng").click();
          await button(page, "Toàn màn hình").click();
          await expect(button(page, "Thoát toàn màn hình")).toBeVisible();
          await button(page, "Thoát toàn màn hình").click();
        }
        peer.on("connect", () =>
          peer.emit("hello", {
            role: "player",
            code,
            name: "Người chơi thứ hai",
          }),
        );
        peer.on("seat", () => peer.emit("ready", true));
        peer.connect();
        await phone.goto("/join?code=" + code);
        await phone.getByLabel("Tên người chơi").fill("Mèo Mướp");
        await button(phone, "Vào phòng").tap();
        await button(phone, "Sẵn sàng").tap();
        await expect
          .poll(() => room?.seats.filter((seat) => seat.ready).length)
          .toBe(2);

        await button(page, "Chọn game").click();
        if (game.id === "crown-capture") await shot(page, "03-catalog");
        await page
          .getByRole("button", { name: new RegExp("^" + game.title) })
          .click();
        if (game.card) await button(page, "Mở bàn bài").click();
        else await button(page, "Xem hướng dẫn").click();
        if (game.id === "crown-capture") await shot(page, "04-tutorial");
        await button(
          page,
          game.id === "animal-football" ? "Tùy chỉnh trận" : "Bắt đầu",
        ).click();
        if (game.id === "animal-football")
          await button(page, "Bình chọn sân").click();
        const votes = [
          "sumo",
          "animal-kart",
          "animal-football",
          "gift-thief",
          "crown-capture",
          "animal-kitchen",
        ];
        if (votes.includes(game.id)) {
          const finish = button(page, "Kết thúc bình chọn");
          await expect(finish).toBeVisible();
          await phone.setViewportSize({ width: 667, height: 320 });
          await expect(button(phone, "Chọn")).toBeInViewport({ ratio: 1 });
          await expect(
            phone.getByRole("button", { name: "Trái" }),
          ).toBeInViewport({ ratio: 1 });
          await expect(
            phone.getByRole("button", { name: "Phải" }),
          ).toBeInViewport({ ratio: 1 });
          expect(
            await phone.evaluate(() => document.documentElement.scrollHeight),
          ).toBeLessThanOrEqual(321);
          await shot(phone, "phone-map-landscape");
          await phone.setViewportSize({ width: 844, height: 390 });
          if (game.id === "crown-capture") {
            const cards = page.locator(".map-vote-grid article");
            await expect(cards).toHaveCount(8);
            await expect(cards.last()).toBeInViewport({ ratio: 1 });
            await expect(finish).toBeInViewport({ ratio: 1 });
            await shot(page, "05-map-vote");
          }
          await finish.click();
        }
        if (game.id === "animal-football") await button(page, "Ra sân").click();
        if (game.id === "animal-kitchen") await button(page, "Vào bếp").click();
        if (game.id === "zombie") {
          const advance = page
            .locator(".zi-party")
            .getByRole("button", { name: "Tiếp tục", exact: true });
          await advance.click();
          await page.getByRole("button", { name: /^Dễ/ }).click();
          await advance.click();
          await expect(page.locator(".zi-party")).toHaveAttribute(
            "data-stage",
            "battle",
            { timeout: 12000 },
          );
        }

        const bar = page.getByRole("navigation", {
          name: "Điều khiển chủ phòng",
        });
        const pause = button(page, "Tạm dừng");
        await expect(pause).toBeVisible({ timeout: 14000 });
        await expect(bar.getByRole("button")).toHaveText([
          "Tạm dừng",
          "Công cụ",
          "Toàn màn hình",
        ]);
        const bounds = await bar.boundingBox();
        expect(bounds!.y + bounds!.height).toBeCloseTo(708, 0);
        await expect.poll(() => room?.phase).toBe("PLAYING");
        const stage = page.locator(
          ".stage, .symbol-party, .kitchen-stage, .zi-party, .card-table-page",
        );
        const frame = await stage.boundingBox();
        expect(frame!.y).toBeCloseTo(0, 0);
        expect(frame!.height).toBeCloseTo(720, 0);
        await bar.getByRole("button", { name: "Công cụ" }).click();
        await expect(
          bar.getByRole("button", { name: "Cài đặt" }),
        ).toBeVisible();
        await bar.getByRole("button", { name: "Công cụ" }).click();
        await expect(
          phone.locator(
            game.card
              ? ".card-phone"
              : game.id === "zombie"
                ? ".zi-phone"
                : ".active-phone",
          ),
        ).toBeVisible();
        await expect(
          page.locator(".count, .kitchen-stage-overlay"),
        ).toHaveCount(0);
        await expect
          .poll(() =>
            phone.evaluate(() => document.documentElement.scrollWidth),
          )
          .toBeLessThanOrEqual(845);
        const atmosphere = page.locator(".arena-atmosphere");
        if (!game.card) {
          await expect(atmosphere).toBeVisible();
          await expect(atmosphere).toHaveCSS("pointer-events", "none");
        }
        const music = page.locator("audio[data-match-music]");
        if (game.card) await expect(music).toHaveCount(0);
        else {
          await expect(music).toHaveAttribute("data-match-music", game.id);
          await expect
            .poll(
              () =>
                music.evaluate(
                  (node: HTMLAudioElement) =>
                    !node.paused && node.currentTime > 0 && !node.error,
                ),
              { timeout: 10_000 },
            )
            .toBe(true);
          await expect(page.locator("html")).toHaveAttribute(
            "data-sample-played",
            "true",
          );
          if (game.id === "crown-capture") {
            await bar.getByRole("button", { name: "Công cụ" }).click();
            await bar.getByRole("button", { name: "Cài đặt" }).click();
            const settings = page.getByRole("dialog", { name: "Cài đặt" });
            const volume = settings.getByRole("slider", { name: "Nhạc nền" });
            await volume.press("Home");
            await expect
              .poll(() =>
                music.evaluate((node: HTMLAudioElement) => node.volume),
              )
              .toBe(0);
            await volume.press("End");
            await expect
              .poll(() =>
                music.evaluate((node: HTMLAudioElement) => node.volume),
              )
              .toBe(1);
            await settings.getByRole("button", { name: "Đóng" }).click();
          }
        }
        await shot(page, "host-playing");
        await shot(phone, "phone-landscape");

        await pause.click();
        const panel = page.getByRole("dialog", { name: "Tạm dừng" });
        await expect(panel).toBeVisible();
        await expect(panel.getByRole("button")).toHaveText(
          game.card
            ? ["Tiếp tục", "Về sảnh"]
            : ["Tiếp tục", "Chơi lại hiệp", "Về sảnh"],
        );
        if (!game.card) {
          await expect
            .poll(() => music.evaluate((node: HTMLAudioElement) => node.paused))
            .toBe(true);
          await expect(atmosphere).toHaveAttribute("data-paused", "true");
          await expect(atmosphere.locator("i").first()).toHaveCSS(
            "animation-play-state",
            "paused",
          );
        }
        if (game.id === "poker-holdem") {
          await bar.getByRole("button", { name: "Công cụ" }).click();
          await bar.getByRole("button", { name: "Cài đặt" }).click();
          const settings = page.getByRole("dialog", { name: "Cài đặt" });
          await expect(settings).toBeVisible();
          await settings.getByRole("button", { name: "Đóng" }).click();
        }
        await shot(page, "host-paused");
        const before = room?.cards?.deadline;
        if (game.card) {
          const revision = room?.cards?.revision;
          await expect.poll(() => room?.paused).toBe(true);
          expect(room?.cards?.revision).toBe(revision);
        }
        await button(page, "Tiếp tục").click();
        await expect(pause).toBeVisible({ timeout: 12000 });
        if (!game.card)
          await expect
            .poll(() => music.evaluate((node: HTMLAudioElement) => node.paused))
            .toBe(false);
        if (game.card && before)
          await expect
            .poll(() => room?.cards?.deadline)
            .toBeGreaterThan(before);
        if (game.id === "bomb-tag") {
          const replay = bar.getByRole("button", {
            name: "Chơi lại",
            exact: true,
          });
          await expect(replay).toBeVisible({ timeout: 45000 });
          await shot(page, "host-results");
          await replay.click();
          await expect(button(page, "Bắt đầu")).toBeVisible();
        }
        const tools = bar.getByRole("button", { name: "Công cụ" });
        if (await tools.isVisible()) await tools.click();
        await bar.getByRole("button", { name: "Về sảnh" }).click();
        await expect(
          page.getByRole("heading", { name: "Chọn game", exact: true }),
        ).toBeVisible();
        expect(room?.code).toBe(code);
        expect(room?.seats.map((seat) => seat.name)).toEqual(
          expect.arrayContaining(["Mèo Mướp", "Người chơi thứ hai"]),
        );
        await bar
          .getByRole("button", { name: "Về phòng chờ", exact: true })
          .click();
        await expect(button(page, "Chọn game")).toBeVisible();
        expect(errors).toEqual([]);
      } finally {
        peer.disconnect();
        await phone.close();
      }
    },
  );
}
