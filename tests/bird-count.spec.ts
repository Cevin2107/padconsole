import { expect, test } from "@playwright/test";
import { io, type Socket } from "socket.io-client";
import type { RoomView } from "../packages/shared/model";
import type { Flock } from "../games/bird-count";

for (const size of [2, 4, 6, 8]) {
  test(
    "Bird Count LAN with " + size + " seats",
    async ({ browser, page, baseURL }, info) => {
      const clients: Socket[] = [];
      const bySeat = new Map<number, Socket>();
      await page.setViewportSize({ width: 1440, height: 810 });
      let flock: Flock | undefined;
      page.on("websocket", (wire) =>
        wire.on("framereceived", ({ payload }) => {
          if (
            typeof payload !== "string" ||
            !payload.startsWith('42["birdFlock",')
          )
            return;
          flock = JSON.parse(payload.slice(2))[1] as Flock;
        }),
      );
      await page.goto("/");
      const code = new URL(
        await page.locator(".share code").innerText(),
      ).searchParams.get("code");
      const phone = await browser.newPage({
        viewport: { width: 812, height: 375 },
        hasTouch: true,
      });
      try {
        await phone.goto("/join?code=" + code);
        await phone.getByLabel("Tên người chơi").fill("Mai");
        await phone.getByRole("button", { name: "Vào phòng" }).click();
        await phone
          .getByRole("button", { name: "Sẵn sàng", exact: true })
          .click();
        let view: RoomView | undefined;
        let leaked = false;
        await Promise.all(
          Array.from(
            { length: size - 1 },
            (_, i) =>
              new Promise<void>((resolve, reject) => {
                const client = io(baseURL!, {
                  transports: ["websocket"],
                  forceNew: true,
                });
                clients.push(client);
                client.on("birdFlock", () => {
                  leaked = true;
                });
                client.once("connect_error", reject);
                client.once("problem", reject);
                client.on("room", (next: RoomView) => {
                  view = next;
                });
                client.once("connect", () =>
                  client.emit("hello", {
                    role: "player",
                    code,
                    name: "Khách " + (i + 2),
                  }),
                );
                client.once("seat", ({ id }: { id: number }) => {
                  bySeat.set(id, client);
                  client.emit("ready", true);
                  resolve();
                });
              }),
          ),
        );
        await page.getByRole("button", { name: "Chọn game" }).click();
        await page.getByRole("button", { name: /Bird Count/ }).click();
        await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
        await page
          .getByRole("button", { name: "Bắt đầu", exact: true })
          .click();
        await expect(
          page.getByRole("heading", { name: "Có bao nhiêu chú chim?" }),
        ).toBeVisible();
        await expect(
          page.getByRole("img", { name: "Đàn chim trên đồng cỏ" }),
        ).toBeVisible();
        await expect(page.getByRole("alert")).toHaveCount(0);
        await expect.poll(() => flock?.birds.length ?? 0).toBeGreaterThan(2);
        const count = phone.getByRole("button", { name: /COUNT/ });
        await count.tap();
        await count.tap();
        await expect(
          page.locator(".bird-seat").filter({ hasText: "Mai" }).locator("b"),
        ).toHaveText("02");
        if (size === 8) {
          await page.screenshot({ path: info.outputPath("bird-party.png") });
          await phone.screenshot({
            path: info.outputPath("bird-controller.png"),
          });
        }
        await phone.getByRole("button", { name: /CONFIRM/ }).tap();
        await expect(
          phone.getByRole("status").filter({ hasText: "Sai đáp án" }),
        ).toBeVisible();
        for (const peer of clients)
          peer.emit("birdAction", {
            key: flock!.key,
            count: flock!.birds.length,
            confirm: true,
          });
        await expect(page.locator(".bird-results li")).toHaveCount(size);
        expect(view?.bird?.entries.filter((e) => e.points === 1)).toHaveLength(
          1,
        );
        expect(leaked).toBe(false);
        if (size === 8)
          await page.screenshot({
            path: info.outputPath("bird-round-result.png"),
          });
        await expect(
          page.getByText("Ván 2 / 10", { exact: true }),
        ).toBeVisible();
        if (size === 8) {
          const firstWinner = view!.bird!.entries.find(
            (entry) => entry.points === 1,
          )!.id;
          const opponent = [...bySeat.keys()].find((id) => id !== firstWinner)!;
          for (let round = 2; round <= 11; round++) {
            await expect(
              page.getByText(
                round > 10 ? "Ván phụ 1" : "Ván " + round + " / 10",
                { exact: true },
              ),
            ).toBeVisible();
            await expect.poll(() => view?.bird?.stage).toBe("count");
            await expect.poll(() => flock?.key).toBe(view!.bird!.key);
            if (round === 10)
              await page.screenshot({
                path: info.outputPath("bird-expert.png"),
              });
            if (round === 11) {
              expect(view?.bird?.eligible).toEqual(
                expect.arrayContaining([firstWinner, opponent]),
              );
              expect(view?.bird?.eligible).toHaveLength(2);
            }
            const shooter = bySeat.get(round % 2 ? firstWinner : opponent)!;
            shooter.emit("birdAction", {
              key: flock!.key,
              count: flock!.birds.length,
              confirm: true,
            });
            await expect(
              page.getByRole("heading", { name: /chú chim$/ }),
            ).toBeVisible();
          }
          await expect(
            page.getByRole("heading", { name: "Bảng xếp hạng chung cuộc" }),
          ).toBeVisible();
          await expect(page.locator(".bird-results li").first()).toContainText(
            "6 điểm",
          );
          await page.screenshot({ path: info.outputPath("bird-final.png") });
          await page
            .getByRole("button", { name: "Chơi lại", exact: true })
            .first()
            .click();
          await expect(
            page.getByRole("button", { name: "Bắt đầu", exact: true }),
          ).toBeVisible();
        }
      } finally {
        await phone.close();
        clients.forEach((client) => client.disconnect());
      }
    },
  );
}
