import { expect, test, type Page, type WebSocketRoute } from "@playwright/test";
import { newWorld } from "../packages/shared/physics";
import { zombie } from "../games/zombie-survival/index";
import type { RoomView, World } from "../packages/shared/model";

test("two live controllers vote, equip, dash and recover from a dropped connection", async ({
  page,
  browser,
}, info) => {
  const phones = await Promise.all(
    [0, 1].map(() =>
      browser.newPage({
        viewport: { width: 844, height: 390 },
        hasTouch: true,
      }),
    ),
  );
  const errors: string[] = [];
  for (const client of [page, ...phones])
    client.on("pageerror", (e) => errors.push(e.message));
  let driver: WebSocketRoute | undefined;
  let networkDown = false;
  await phones[0].routeWebSocket(/\/socket\.io\//, (route) => {
    if (networkDown) return route.close({ code: 1011, reason: "Offline" });
    driver = route;
    route.connectToServer();
  });
  try {
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.goto("/?mode=host");
    const url = new URL(await page.locator("code").innerText());
    for (const [i, phone] of phones.entries()) {
      await phone.goto("/join?code=" + url.searchParams.get("code"));
      await phone.getByLabel("Tên người chơi").fill(["Mèo Đêm", "Gấu Mật"][i]);
      await phone
        .getByRole("button", { name: "Vào phòng", exact: true })
        .click();
      await phone
        .getByRole("button", { name: "Sẵn sàng", exact: true })
        .click();
    }
    await page.getByRole("button", { name: "Chọn game", exact: true }).click();
    await page.getByRole("button", { name: /^Zombie Invasion/ }).click();
    await page.getByRole("button", { name: "Xem hướng dẫn" }).click();
    await page.getByRole("button", { name: "Bắt đầu", exact: true }).click();
    await expect(
      phones[0].getByRole("button", { name: "Whispering Woods" }),
    ).toBeVisible();
    const host = page.locator(".zi-party");
    await expect(host).toHaveAttribute("data-stage", "map");
    await expect
      .poll(async () =>
        page.evaluate(() =>
          Array.from(document.querySelectorAll(".zi-map")).every((e) =>
            getComputedStyle(e).backgroundImage.includes(".webp"),
          ),
        ),
      )
      .toBe(true);
    await phones[0].getByRole("button", { name: "Whispering Woods" }).tap();
    await expect(page.getByText("1 phiếu", { exact: true })).toBeVisible();
    await page.screenshot({
      path: info.outputPath("01-map-vote.png"),
      animations: "disabled",
    });
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await page.getByRole("button", { name: /^Dễ/ }).click();
    await expect(host).toHaveAttribute("data-stage", "weapons");
    await phones[0].getByRole("button", { name: /^SMG/ }).tap();
    await phones[1].getByRole("button", { name: /^Medical Gun/ }).tap();
    await expect(
      phones[0].getByRole("button", { name: /^SMG/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      phones[1].getByRole("button", { name: /^Medical Gun/ }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator(".zi-weapons article")).toHaveCount(8);
    expect(
      await page
        .locator(".zi-weapons article")
        .evaluateAll((cards) =>
          cards.every((card) => card.scrollWidth <= card.clientWidth + 1),
        ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("02-weapons.png"),
      animations: "disabled",
    });
    await page.getByRole("button", { name: "Tiếp tục" }).click();
    await expect(host).toHaveAttribute("data-stage", "countdown");
    await page.screenshot({
      path: info.outputPath("03-countdown.png"),
      animations: "disabled",
    });
    await expect(host).toHaveAttribute("data-stage", "battle");
    await expect(
      phones[0].getByRole("group", { name: "Joystick" }),
    ).toBeVisible();
    await phones[0].getByRole("button", { name: /^DASH/ }).tap();
    await expect(phones[0].locator(".zi-dash small")).toHaveText(/^[\d.]+ s$/);
    await expect(
      phones[0].getByRole("button", { name: "Giữ để cứu" }),
    ).toBeDisabled();
    await expect(page.locator(".zi-seat")).toHaveCount(2);
    const seat = await phones[0].evaluate(() => sessionStorage.getItem("arena:player"));
    networkDown = true;
    await driver!.close({ code: 1011, reason: "Network interrupted" });
    await expect(phones[0].getByRole("status")).toContainText("Đang kết nối lại");
    await expect(phones[0].getByLabel("Tên người chơi")).toHaveCount(0);
    networkDown = false;
    await expect(
      phones[0].getByRole("group", { name: "Joystick" }),
    ).toBeVisible();
    await expect(phones[0].locator(".zi-phone-player")).toContainText("SMG");
    expect(await phones[0].evaluate(() => sessionStorage.getItem("arena:player"))).toBe(seat);
    await expect(host).toHaveAttribute("data-stage", "battle");
    await expect(page.locator(".zi-stats span").last()).toHaveText(
      /^[1-9]\d* zombie$/,
      { timeout: 15000 },
    );
    await page.screenshot({ path: info.outputPath("04-live-gameplay.png") });
    await phones[0].screenshot({ path: info.outputPath("10-controller.png") });
    await expect(host).toHaveAttribute("data-stage", "upgrade", {
      timeout: 35000,
    });
    const upgrade = phones[0].locator(".zi-upgrades button").first();
    await expect(upgrade).toBeVisible();
    await upgrade.tap();
    await expect(upgrade).toHaveAttribute("aria-pressed", "true");
    await page.screenshot({
      path: info.outputPath("07-live-upgrade.png"),
      animations: "disabled",
    });
    expect(errors).toEqual([]);
  } finally {
    await Promise.all(phones.map((phone) => phone.close()));
  }
});

function fixture(players = 8) {
  const seats = Array.from({ length: players }, (_, id) => ({
    id,
    name: [
      "Mèo Đêm",
      "Gấu Mật",
      "Hổ Vàng",
      "Ếch Xanh",
      "Cún Con",
      "Bò Sữa",
      "Heo Hồng",
      "Thỏ Trắng",
      "Gấu Trúc",
      "Sói Xám",
      "Mèo Mun",
      "Hổ Con",
    ][id],
    avatar: id % 10,
    ready: true,
    online: true,
  }));
  const world = newWorld(seats, "Đảo nổi", 512, zombie);
  world.t = 30;
  Object.assign(world.zombie!, { stage: "battle", until: 72, wave: 7 });
  const room: RoomView = {
    code: "ZQA1",
    phase: "PLAYING",
    paused: false,
    count: 0,
    round: 1,
    rounds: 1,
    leg: 0,
    queue: ["zombie"],
    game: "zombie",
    map: "Đảo nổi",
    seats,
    points: {},
    match: {},
    roundScore: {},
    url: "",
  };
  world.players.forEach((p, i) => {
    p.x = Math.cos((i / players) * 6.283) * 340;
    p.y = Math.sin((i / players) * 6.283) * 185;
  });
  return { room, world };
}
async function fakeRoom(
  page: Page,
  room: RoomView,
  world: World,
  controller = false,
) {
  const mode = controller ? "player" : "host";
  await page.addInitScript(
    ({ mode, code }) =>
      sessionStorage.setItem(
        "arena:" + mode,
        JSON.stringify({ code, token: "visual-fixture", name: "Mèo Đêm" }),
      ),
    { mode, code: room.code },
  );
  await page.routeWebSocket("**/socket.io/**", (ws) => {
    const packet = (name: string, payload: unknown) =>
      ws.send("42" + JSON.stringify([name, payload]));
    ws.onMessage((data) => {
      if (data === "40") ws.send('40{"sid":"fixture"}');
      if (typeof data === "string" && data.startsWith('42["hello"')) {
        packet("seat", {
          id: controller ? 0 : -1,
          code: room.code,
          token: "visual-fixture",
        });
        packet("room", room);
        setTimeout(
          () =>
            controller
              ? packet("hud", {
                  alive: true,
                  cool: 0,
                  item: "",
                  t: world.t,
                  zombie: {
                    stage: "battle",
                    wave: world.zombie!.wave,
                    remaining: 42,
                    map: 2,
                    state: world.zombie!.party[0],
                    nearby: true,
                  },
                })
              : packet("world", world),
          160,
        );
      }
    });
    ws.send(
      '0{"sid":"fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}',
    );
  });
  await page.goto(controller ? "/join?code=" + room.code : "/?mode=host");
}
test("visual QA at 720p, 1080p and 1440p across combat states", async ({
  page,
}, info) => {
  const { room, world } = fixture(12),
    z = world.zombie!;
  z.enemies = Array.from({ length: 150 }, (_, id) => ({
    id,
    kind: id % 8,
    x: Math.sin(id * 2.04) * 720,
    y: Math.cos(id * 4.19) * 347,
    hp: 50,
    max: 65,
    attack: 33,
    angle: id,
    hit: id % 13 === 0 ? world.t - 0.01 : 0,
  }));
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await fakeRoom(page, room, world);
  await expect(page.locator(".zi-seat")).toHaveCount(12);
  await expect(page.locator(".zi-battle-hud")).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(page.locator(".zi-party")).toHaveAttribute(
    "data-stage",
    "battle",
  );
  for (const [width, height] of [
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page
        .locator(".zi-seat")
        .last()
        .evaluate((e) => {
          const r = e.getBoundingClientRect();
          return (
            r.bottom <= innerHeight && r.right <= innerWidth && r.width >= 47
          );
        }),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath("05-horde-" + height + ".png"),
    });
  }
  expect(errors).toEqual([]);
});
for (const scene of [
  "revive",
  "upgrade",
  "boss",
  "victory",
  "defeat",
] as const) {
  test("visual QA " + scene, async ({ page }, info) => {
    const { room, world } = fixture(),
      z = world.zombie!;
    if (scene === "revive") {
      const p = world.players[0];
      p.alive = false;
      Object.assign(z.party[p.id], { hp: 0, down: world.t + 15, revive: 1.7 });
      z.note = { text: p.name + " NEEDS HELP!", until: world.t + 2 };
    } else if (scene === "upgrade") {
      z.stage = "upgrade";
      z.until = world.t + 12;
      z.party[0].selected = 10;
      z.party[2].selected = 0;
    } else if (scene === "boss") {
      z.wave = 10;
      z.enemies = [
        {
          id: 99,
          kind: 8,
          x: 60,
          y: 85,
          hp: 1170,
          max: 2300,
          attack: 31,
          windup: 30.5,
          angle: 0,
          hit: 28,
        },
      ];
      z.hazards = [
        {
          x: 60,
          y: 80,
          r: 123,
          warn: world.t + 0.55,
          until: world.t + 1,
          damage: 30,
        },
      ];
    } else {
      room.phase = "FINAL_RESULT";
      room.zombieResult = {
        outcome: scene,
        map: 2,
        wave: scene === "victory" ? 10 : 7,
        kills: 253,
        awards: [
          "Zombie Slayer",
          "Guardian Angel",
          "Team Doctor",
          "Heavy Hitter",
          "Survivor",
          "MVP",
        ].map((title, id) => ({ title, id, value: id * 5 + 3 })),
      };
    }
    await page.setViewportSize({ width: 1920, height: 1080 });
    await fakeRoom(page, room, world);
    if (scene === "revive")
      await expect(page.getByText("SOS · 15", { exact: true })).toBeVisible();
    if (scene === "upgrade")
      await expect(
        page.getByRole("heading", { name: "Chọn nâng cấp" }),
      ).toBeVisible();
    if (scene === "boss")
      await expect(page.locator(".zi-boss")).toContainText("King Zombo");
    if (scene === "victory" || scene === "defeat")
      await expect(
        page.getByRole("heading", {
          name: scene === "victory" ? "TEAM SURVIVED!" : "THE HORDE WON",
        }),
      ).toBeVisible();
    await page.screenshot({
      path: info.outputPath(scene + ".png"),
      animations: "disabled",
    });
  });
}
