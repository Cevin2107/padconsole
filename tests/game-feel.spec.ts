import { expect, test, type Page } from "@playwright/test";
import { animalKart } from "../games/animal-kart/index";
import { bombTag } from "../games/bomb-tag";
import { animalFootball, footballHud } from "../games/animal-football/index";
import { zombie } from "../games/zombie-survival/index";
import { newWorld } from "../packages/shared/physics";
import { games, playableGameIds } from "../packages/shared/registry";
import type { Module, RoomView, World } from "../packages/shared/model";

function fixture(game: Module) {
  const seats = Array.from({ length: 6 }, (_, id) => ({
    id,
    name: ["Mèo Đêm", "Gấu Mật", "Hổ Vàng", "Cún Con", "Thỏ Trắng", "Ếch Xanh"][
      id
    ],
    avatar: id,
    ready: true,
    online: true,
  }));
  const world = newWorld(seats, "Đảo nổi", 439, game);
  const room: RoomView = {
    code: "FEEL1",
    phase: "PLAYING",
    paused: false,
    count: 0,
    round: 1,
    rounds: 1,
    leg: 0,
    queue: [game.id],
    game: game.id,
    map: "Đảo nổi",
    seats,
    points: {},
    match: {},
    roundScore: {},
    url: "",
  };
  return { room, world };
}
async function open(page: Page, room: RoomView, world: World, hud?: object, onInput?: (data: { brake?: boolean }) => void) {
  const mode = hud ? "player" : "host";

  await page.addInitScript(
    ({ mode, code }) => {
      sessionStorage.setItem(
        "arena:" + mode,
        JSON.stringify({ code, token: "fixture", name: "Mèo Đêm" }),
      );
      const taps: unknown[] = [];
      Object.defineProperty(window, "qaVibrations", { value: taps });
      Object.defineProperty(navigator, "vibrate", {
        writable: true,
        value: (pattern: unknown) => {
          taps.push(pattern);
          return true;
        },
      });
    },
    { mode, code: room.code },
  );
  await page.routeWebSocket("**/socket.io/**", (ws) => {
    const send = (name: string, payload: unknown) =>
      ws.send("42" + JSON.stringify([name, payload]));
    ws.onMessage((data) => {
      if (data === "40") ws.send('40{"sid":"fixture"}');
      if (typeof data === "string" && data.startsWith('42["input",')) {
        onInput?.(JSON.parse(data.slice(2))[1]);
      }
      if (typeof data !== "string" || !data.startsWith('42["hello"')) return;
      send("seat", { id: hud ? 0 : -1, code: room.code, token: "fixture" });
      send("room", room);
      const state = () =>
        hud
          ? send("hud", { alive: true, cool: 0, item: "", ...hud })
          : send("world", world);
      const interval = setInterval(state, 125);
      ws.onClose(() => clearInterval(interval));
    });
    ws.send(
      '0{"sid":"fixture","upgrades":[],"pingInterval":25000,"pingTimeout":20000,"maxPayload":1000000}',
    );
  });
  await page.setViewportSize(
    hud ? { width: 844, height: 390 } : { width: 1440, height: 810 },
  );
  await page.goto(hud ? "/join?code=" + room.code : "/?mode=host");
}
test("Zombie rescue press and release recover after brief WebSocket congestion", async ({ page }) => {
  const { room, world } = fixture(zombie);
  const brakes: boolean[] = [];
  await open(page, room, world, {
    zombie: { stage: "battle", state: world.zombie!.party[0], nearby: true, remaining: 20 },
  }, input => brakes.push(!!input.brake));
  const revive = page.getByRole("button", { name: "Giữ để cứu" });
  await expect(revive).toBeEnabled();
  await page.evaluate(() => new Promise<void>((resolve) => {
    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
      WebSocket.prototype.send = send;
      Object.defineProperty(this, "bufferedAmount", {
        configurable: true,
        get: () => Reflect.get(window, "qaCongested") ? 8192 : 0,
      });
      send.call(this, data);
      resolve();
    };
  }));
  await revive.hover();
  await page.evaluate(() => Reflect.set(window, "qaCongested", true));
  await page.mouse.down();
  expect(brakes).not.toContain(true);
  await page.evaluate(() => Reflect.set(window, "qaCongested", false));
  await expect.poll(() => brakes.includes(true)).toBe(true);
  await page.mouse.up();
  await expect.poll(() => brakes.at(-1)).toBe(false);
});

test("Zombie raid alert and attack telegraphs", async ({ page }, info) => {
  const { room, world } = fixture(zombie),
    z = world.zombie!;
  world.t = 14;
  z.stage = "battle";
  z.until = 30;
  z.raid = 1;
  z.note = { text: "MƯA ĐỘC · TẢN RA!", until: 16 };
  z.hazards = [{ x: 125, y: 5, r: 70, warn: 14.45, until: 16, damage: 16 }];
  z.enemies = Array.from({ length: 28 }, (_, i) => ({
    id: i,
    x: Math.cos(i * 2.2) * (210 + i * 9),
    y: Math.sin(i * 1.8) * 280,
    kind: [1, 3, 6, 4, 0][i % 5],
    hp: 60,
    max: 60,
    hit: 0,
    angle: i,
    attack: 20,
    ...(i === 2
      ? { windup: 14.5, pattern: 1, target: { x: -30, y: -45 } }
      : {}),
  }));
  await open(page, room, world);
  await expect(
    page.getByText("MƯA ĐỘC · TẢN RA!", { exact: true }),
  ).toBeVisible();
  const clock = await page.locator(".zi-wave").boundingBox();
  const alert = await page.locator(".zi-callout").boundingBox();
  expect(alert!.y).toBeGreaterThanOrEqual(clock!.y + clock!.height);
  await page.screenshot({ path: info.outputPath("zombie-raid.png") });
});
test("Kart shows dynamic hazards and vibrates on a heavy hit", async ({
  page,
  browser,
}, info) => {
  const { room, world } = fixture(animalKart),
    k = world.kart!;
  world.t = 8;
  k.trackAlert = { label: "SẤM SÉT", at: 7 };
  k.trackTraps = [
    { x: 740, y: 248, kind: "lightning", radius: 54, warn: 7.8, until: 10 },
    { x: 960, y: 250, kind: "lightning", radius: 54, warn: 8.7, until: 11 },
  ];
  k.cars[0].speed = 360;
  k.cars[0].turbo = 9;
  k.cars[1].sliding = true;
  k.cars[1].drift = 0.8;
  k.cars[0].impact = { at: 7.92, kind: "SẤM SÉT", force: 0.72 };
  await open(page, room, world);
  await expect(page.locator(".kart-track-alert")).toContainText("SẤM SÉT");
  await expect(page.locator(".kart-minimap circle")).toHaveCount(
    world.players.length,
  );
  await expect(page.locator(".kart-lap-pips i")).toHaveCount(3);
  const invite = await page.locator(".host-invite-floating").boundingBox();
  const ranking = await page.locator(".kart-hud ol").boundingBox();
  expect(invite!.y).toBeGreaterThan(ranking!.y + ranking!.height);
  await page.waitForTimeout(200);
  await page.screenshot({ path: info.outputPath("kart-track-hazard.png") });
  const phone = await browser.newPage({ hasTouch: true });
  try {
    await open(phone, room, world, {
      kart: { ...k.cars[0], finalLap: false, turboActive: true },
    });
    await expect(phone.locator(".kart-pad-status")).toContainText(
      "ĐANG TĂNG TỐC",
    );
    await expect(phone.getByRole("meter", { name: "Tốc độ" })).toBeVisible();
    await expect(phone.locator(".kart-pad-impact")).toHaveText(/SẤM SÉT/);
    await expect
      .poll(() => phone.evaluate(() => Reflect.get(window, "qaVibrations")))
      .toContainEqual([45, 35, 65]);
    await phone.screenshot({ path: info.outputPath("kart-impact-phone.png") });
  } finally {
    await phone.close();
  }
});
test("Bomb Tag shows the fuse, handoff and explosion", async ({
  page,
}, info) => {
  const { room, world } = fixture(bombTag);
  const state = world.tag!;
  world.holder = 1;
  world.t = 8.1;
  state.armedAt = 0;
  state.expires = 12;
  state.event = {
    kind: "pass",
    at: 8,
    from: 0,
    to: 1,
    x: world.players[0].x,
    y: world.players[0].y,
  };
  await open(page, room, world);
  await expect(page.locator(".tag-clock")).toHaveAttribute(
    "data-urgent",
    "true",
  );
  const fuseWidth = await page
    .locator(".tag-fuse i")
    .evaluate((node) => Number.parseFloat((node as HTMLElement).style.width));
  expect(fuseWidth).toBeCloseTo(32.5, 1);
  await expect(page.locator(".tag-roster [data-holder=true]")).toHaveAttribute(
    "title",
    room.seats[1].name,
  );
  await expect(page.locator(".tag-hud p")).toContainText(
    room.seats[0].name + " → " + room.seats[1].name,
  );
  await page.screenshot({ path: info.outputPath("bomb-handoff.png") });
  world.players[1].alive = false;
  world.holder = -1;
  world.t = 12.18;
  state.event = { ...state.event, kind: "out", at: 12, from: 1, to: -1 };
  await expect(page.locator(".tag-roster [data-eliminated=true]")).toHaveCount(
    1,
  );
  await expect(page.locator(".tag-hud p")).toContainText("đã bị loại");
  await page.screenshot({ path: info.outputPath("bomb-explosion.png") });
});
test("Football renders field pickups and the held skill on the controller", async ({
  page,
  browser,
}, info) => {
  const { room, world } = fixture(animalFootball),
    f = world.football!;
  world.t = 10;
  f.elapsed = 10;
  f.players[0].skill = "burst";
  f.event = { label: "KỸ NĂNG XUẤT HIỆN", id: -1, at: 9.5 };
  f.skillDrops = [
    { x: 120, y: 105, kind: "raid", until: 23 },
    { x: -220, y: -125, kind: "strike", until: 23 },
  ];
  await open(page, room, world);
  await expect(
    page.getByText("KỸ NĂNG XUẤT HIỆN", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(200);
  await page.screenshot({ path: info.outputPath("football-field-skills.png") });
  const phone = await browser.newPage({ hasTouch: true });
  try {
    await open(phone, room, world, { football: footballHud(world, 0) });
    await expect(phone.getByRole("button", { name: /BỨT TỐC/ })).toBeEnabled();
    await phone.screenshot({
      path: info.outputPath("football-skill-phone.png"),
    });
  } finally {
    await phone.close();
  }
});

for (const id of playableGameIds.filter(id => id !== "animal-park")) {
  test(
    id + " uses the left half for movement and the right half for actions",
    async ({ page }, info) => {
      const { room, world } = fixture(games[id]);
      await open(
        page,
        room,
        world,
        world.zombie
          ? {
              zombie: {
                stage: "battle",
                state: world.zombie.party[0],
                map: world.zombie.map,
                remaining: 20,
              },
            }
          : id === "symbol-survival"
            ? { symbol: { alive: true, round: 3, players: 4, warning: true } }
            : id === "bomb-tag"
              ? { carrying: true, remaining: 7 }
              : id === "animal-kitchen"
                ? {
                    kitchen: {
                      score: 55,
                      time: 241,
                      cool: 0,
                      hint: "Thớt",
                      station: {
                        label: "Thái nguyên liệu",
                        progress: 0.62,
                        tone: "work",
                        action: "THÁI",
                      },
                    },
                  }
                : {},
      );
      const split = page.locator(".joystick-split");
      const left = split.locator(":scope > :first-child");
      const right = split.locator(":scope > :last-child");
      const fullscreen = page.locator(".controller-fullscreen");
      if (id === "animal-kitchen") {
        await expect(
          page.getByRole("progressbar", { name: "Thái nguyên liệu" }),
        ).toBeVisible();
        await expect(page.locator('[data-key="kitchenWork"]')).toHaveText(
          "THÁI",
        );
      }
      await expect(split).toBeVisible();
      const actionLabel = right.locator("button").first();
      await expect(actionLabel).toHaveCSS("user-select", "none");
      const suppressesLongPress = await actionLabel.evaluate(button => {
        const target = button.querySelector("span, b, small") ?? button;
        return ["contextmenu", "selectstart", "dragstart"].every(type =>
          !target.dispatchEvent(new Event(type, { bubbles: true, cancelable: true })),
        );
      });
      expect(suppressesLongPress).toBe(true);
      await expect(page.locator(".controller-heading strong")).toHaveText(
        games[id].title,
      );
      const subtitle = page.locator(".controller-heading span");
      await expect(subtitle).not.toBeEmpty();
      if (id === "symbol-survival")
        await expect(subtitle).toHaveText("Sắp sập sàn");
      if (id === "bomb-tag") await expect(subtitle).toHaveText(/Đang giữ bom/);
      for (const viewport of [
        { width: 844, height: 390 },
        { width: 568, height: 320 },
      ]) {
        await page.setViewportSize(viewport);
        const [movement, actions, screenButton] = await Promise.all([
          left.boundingBox(),
          right.boundingBox(),
          fullscreen.boundingBox(),
        ]);
        expect(movement?.x).toBe(0);
        expect(movement?.width).toBeCloseTo(viewport.width / 2, 0);
        expect(actions?.x).toBeCloseTo(viewport.width / 2, 0);
        expect(actions?.width).toBeCloseTo(viewport.width / 2, 0);
        const reachable = await right.locator("button").evaluateAll((buttons) =>
          buttons
            .map((button) => button.getBoundingClientRect())
            .filter((rect) => rect.width > 0)
            .map((rect) => [rect.left, rect.right]),
        );
        expect(reachable.length).toBeGreaterThan(0);
        expect(
          Math.max(...reachable.map(([, edge]) => edge)),
        ).toBeGreaterThanOrEqual(viewport.width - 26);
        expect(
          Math.min(...reachable.map(([edge]) => edge)),
        ).toBeGreaterThanOrEqual(viewport.width * 0.61);
        expect(movement!.y + movement!.height).toBeLessThanOrEqual(
          viewport.height + 1,
        );
        if (screenButton)
          expect(screenButton.y + screenButton.height).toBeLessThanOrEqual(
            actions!.y,
          );
      }
      await page.setViewportSize({ width: 844, height: 390 });
      if (id !== "animal-kart") {
        const box = (await left.boundingBox())!;
        await page.mouse.move(box.x + 12, box.y + box.height * 0.7);
        await page.mouse.down();
        await page.mouse.move(box.x + 64, box.y + box.height * 0.7);
        await expect(left.locator(".stick-ring span")).not.toHaveCSS(
          "transform",
          "none",
        );
        await page.mouse.up();
        await expect(left.locator(".stick-ring")).toHaveCount(0);
      }
      await page.screenshot({ path: info.outputPath(id + "-phone.png") });
    },
  );
}
