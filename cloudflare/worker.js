import { DurableObject } from "cloudflare:workers";
import QRCode from "qrcode";
import { createArena } from "../apps/server/arena";
import { ArenaWebSockets } from "./websockets";

const qrRoute = /^\/qr\/([A-Z2-9]{5})$/;
const roomStatusRoute = /^\/room\/([A-Z2-9]{5})\/status$/;
const joinUrl = (code, origin) => `${origin}/join?code=${code}`;

export class Room extends DurableObject {
  transport = new ArenaWebSockets();
  arena = createArena(this.transport, (code, socket) => joinUrl(code, socket.origin));
  timer;

  async fetch(request) {
    const url = new URL(request.url);
    const checkedCode = roomStatusRoute.exec(url.pathname)?.[1];
    if (checkedCode) {
      return new Response(null, {
        status: this.arena.hasRoom(checkedCode) ? 204 : 404,
        headers: { "Cache-Control": "no-store" },
      });
    }
    const code = qrRoute.exec(url.pathname)?.[1];
    if (code) {
      if (!this.arena.hasRoom(code)) return new Response(null, { status: 404 });
      const svg = await QRCode.toString(joinUrl(code, url.origin), { type: "svg", width: 300 });
      return new Response(svg, {
        headers: { "Content-Type": "image/svg+xml", "Cache-Control": "no-store" },
      });
    }
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket" ||
        url.searchParams.get("EIO") !== "4" ||
        url.searchParams.get("transport") !== "websocket") {
      return new Response("Expected a WebSocket connection", { status: 426 });
    }
    if (request.headers.get("Origin") && request.headers.get("Origin") !== url.origin) {
      return new Response("Origin not allowed", { status: 403 });
    }
    const { 0: client, 1: server } = new WebSocketPair();
    server.accept();
    this.transport.connect(server, url.origin);
    this.timer ??= setInterval(() => {
      this.arena.advance();
      if (this.transport.size || this.arena.hasRooms()) return;
      clearInterval(this.timer);
      this.timer = undefined;
    }, 8);
    return new Response(null, { status: 101, webSocket: client });
  }
}

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/socket.io/" || qrRoute.test(url.pathname) || roomStatusRoute.test(url.pathname)) {
      return env.ROOMS.getByName("party-arena-realtime").fetch(request);
    }
    if (url.pathname === "/" || url.pathname === "/join") {
      url.pathname = url.pathname === "/" ? "/index.html" : "/controller.html";
      return env.ASSETS.fetch(new Request(url, request));
    }
    return env.ASSETS.fetch(request);
  },
};
