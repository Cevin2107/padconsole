import { networkInterfaces } from "node:os";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline/promises";
const choices = Object.entries(networkInterfaces()).flatMap(([name, items]) =>
  items
    .filter((ip) => ip.family === "IPv4" && !ip.internal)
    .map((ip) => ({ name, ip: ip.address })),
);
if (!choices.length)
  throw Error("Kết nối Wi-Fi hoặc cắm cáp LAN trước khi chơi.");
choices.forEach((a, i) => console.log(i + 1, a.name, a.ip));
const terminal = createInterface({
  input: process.stdin,
  output: process.stdout,
});
let choice = choices[0];
if (choices.length > 1) {
  do {
    choice =
      choices[
        Number(
          await terminal.question("Chọn số của mạng dùng cho điện thoại: "),
        ) - 1
      ];
  } while (!choice);
}
terminal.close();
const port = process.env.PORT || 4310;
const proc = spawn(
  process.execPath,
  ["--import", "tsx", "apps/server/main.ts"],
  {
    env: { ...process.env, ARENA_IP: choice.ip },
    stdio: ["inherit", "pipe", "inherit"],
  },
);
let opened = false;
proc.stdout.on("data", (buf) => {
  process.stdout.write(buf);
  if (!opened && buf.toString().includes("Party Arena")) {
    opened = true;
    spawn("explorer.exe", ["http://localhost:" + port], { windowsHide: true });
  }
});
proc.on("exit", (code) => (process.exitCode = code ?? 1));
