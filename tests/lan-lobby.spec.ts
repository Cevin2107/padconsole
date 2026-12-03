import { expect, test } from "@playwright/test";
import { io } from "socket.io-client";

test("LAN lobby recovers its QR and reports fresh connection quality", async ({ page, baseURL }, info) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.route("**/qr/*", route => route.abort(), { times: 1 });
  await page.goto("/");
  await page.getByRole("button", { name: /Không tải được mã QR/ }).click();
  const qr = page.getByRole("img", { name: "QR vào phòng" });
  await expect.poll(() => qr.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  await page.getByText("Điện thoại chưa vào được?").click();
  await expect(page.getByText(/Mạng khách có thể chặn/)).toBeVisible();
  await page.getByText("Điện thoại chưa vào được?").click();

  const code = new URL(await page.locator(".share code").innerText()).searchParams.get("code");
  const phone = io(baseURL!, { transports: ["websocket"], autoConnect: false });
  try {
    await new Promise<void>((resolve, reject) => {
      phone.once("connect_error", reject);
      phone.once("problem", reject);
      phone.once("connect", () => phone.emit("hello", { role: "player", code, name: "Mai" }));
      phone.once("seat", () => {
        phone.emit("reportPing", 24);
        phone.emit("ready", true);
        resolve();
      });
      phone.connect();
    });
    await expect(page.getByText("24 ms · Tốt")).toBeVisible();
    await expect(page.getByText("1 đã kết nối · 1 sẵn sàng")).toBeVisible();
    await page.screenshot({ path: info.outputPath("party-wifi.png") });
    await expect(page.getByText("Chưa có số đo")).toBeVisible({ timeout: 12000 });
  } finally {
    phone.disconnect();
  }
});
