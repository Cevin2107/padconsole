import express from "express";
import { createServer } from "node:http";
import { networkInterfaces } from "node:os";
import { resolve } from "node:path";
import QRCode from "qrcode";
import { Server } from "socket.io";
import { createArena } from "./arena";

const app = express(),
  http = createServer(app),
  io = new Server(http, { maxHttpBufferSize: 8192 });
const port = Number(process.env.PORT || 4310);
const ips = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a?.family === "IPv4" && !a.internal)
  .map((a) => a!.address);
const origin =
  "http://" +
  (process.env.ARENA_IP ||
    ips.find((ip) => ip.startsWith("192.168.")) ||
    ips[0] ||
    "127.0.0.1") +
  ":" +
  port;
const joinUrl = (code: string) => `${origin}/join?code=${code}`;
const arena = createArena(io, joinUrl);
app.get("/join", (req, res) => res.sendFile(resolve("dist/controller.html")));
app.get("/room/:code/status", (req, res) => {
  res.set("Cache-Control", "no-store").sendStatus(arena.hasRoom(req.params.code) ? 204 : 404);
});
app.get("/qr/:code", async (req, res) => {
  if (!arena.hasRoom(req.params.code)) {
    res.sendStatus(404);
    return;
  }
  res.type("png").send(await QRCode.toBuffer(joinUrl(req.params.code), { width: 300 }));
});
app.use(express.static(resolve("dist")));
setInterval(arena.advance, 4);
http.listen(port, "0.0.0.0", () =>
  console.log("Party Arena · " + origin + " · Host http://localhost:" + port),
);
