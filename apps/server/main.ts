import express from "express";
import { createServer } from "node:http";
import { isIPv4 } from "node:net";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import QRCode from "qrcode";
import { Server } from "socket.io";
import { createArena } from "./arena";

const app = express(),
  http = createServer(app),
  io = new Server(http, {
    maxHttpBufferSize: 8192,
    pingInterval: 5000,
    pingTimeout: 7000,
  });
const port = Number(process.env.PORT || 4310);
function lanAddress() {
  const adapters = Object.entries(networkInterfaces()).filter(
    ([name]) => !/virtual|vethernet|vmware|wsl|docker|vpn|loopback|tailscale/i.test(name),
  );
  const addresses = adapters.flatMap(([, entries]) => entries ?? []).filter(
    ({ family, internal, address }) =>
      family === "IPv4" && !internal && !address.startsWith("169.254."),
  );
  return addresses[0]?.address ?? "127.0.0.1";
}
const origin = (address = process.env.ARENA_IP || lanAddress()) => `http://${address}:${port}`;
const joinUrl = (code: string, socket: { request?: { socket: { localAddress?: string } } }) => {
  const address = socket.request?.socket.localAddress?.replace(/^::ffff:/, "");
  const direct = address && isIPv4(address) && !address.startsWith("127.") ? address : undefined;
  return `${origin(process.env.ARENA_IP || direct)}/join?code=${code}`;
};
const arena = createArena(io, joinUrl);
app.get("/join", (req, res) => res.sendFile(resolve("dist/controller.html")));
app.get("/room/:code/status", (req, res) => {
  res.set("Cache-Control", "no-store").sendStatus(arena.hasRoom(req.params.code) ? 204 : 404);
});
app.get("/qr/:code", async (req, res) => {
  const url = arena.roomUrl(req.params.code);
  if (!url) {
    res.sendStatus(404);
    return;
  }
  res.type("png").send(await QRCode.toBuffer(url, { width: 300 }));
});
app.use(express.static(resolve("dist")));
setInterval(arena.advance, 4);
http.listen(port, "0.0.0.0", () =>
  console.log("Party Arena · " + origin() + " · Host http://localhost:" + port),
);
