import { Decoder, Encoder, PacketType } from "socket.io-parser";

const pingInterval = 25000;
const pingTimeout = 20000;
const maxPayload = 8192;
const encoder = new Encoder();

// Bridge the JSON-only Socket.IO events used by the game to Workers WebSockets.
export class ArenaWebSockets {
  peers = new Map();
  onConnection;

  get size() {
    return this.peers.size;
  }

  on(event, handler) {
    if (event === "connection") this.onConnection = handler;
  }

  to(target) {
    const emit = (event, payload) => {
      for (const peer of this.peers.values()) {
        if (peer.id === target || peer.room === target) peer.emit(event, payload);
      }
    };
    return { emit, volatile: { emit } };
  }

  connect(ws, origin) {
    const id = crypto.randomUUID();
    const decoder = new Decoder();
    const handlers = new Map();
    let connected = false;
    let closed = false;
    let waitingForPong = false;
    let heartbeat;

    const send = (data) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(data);
    };
    const sendPacket = (packet) => {
      for (const frame of encoder.encode({ nsp: "/", ...packet })) send(`4${frame}`);
    };
    const peer = {
      id,
      origin,
      room: undefined,
      on: (event, handler) => handlers.set(event, handler),
      emit: (event, payload) => sendPacket({ type: PacketType.EVENT, data: [event, payload] }),
      join: (room) => { peer.room = room; },
      leave: (room) => { if (peer.room === room) peer.room = undefined; },
    };
    const cleanup = () => {
      if (closed) return;
      closed = true;
      clearTimeout(heartbeat);
      decoder.destroy();
      this.peers.delete(id);
      handlers.get("disconnect")?.();
    };
    const close = (code, reason) => {
      cleanup();
      if (ws.readyState === WebSocket.OPEN) ws.close(code, reason);
    };
    const ping = () => {
      waitingForPong = true;
      send("2");
      heartbeat = setTimeout(() => close(1001, "Ping timeout"), pingTimeout);
    };

    this.peers.set(id, peer);
    ws.addEventListener("close", cleanup);
    ws.addEventListener("error", () => close(1011, "Connection error"));
    decoder.on("decoded", (packet) => {
      if (packet.nsp !== "/") return close(1008, "Unsupported namespace");
      if (packet.type === PacketType.CONNECT && !connected) {
        connected = true;
        this.onConnection(peer);
        sendPacket({ type: PacketType.CONNECT, data: { sid: id } });
      } else if (packet.type === PacketType.DISCONNECT) {
        close(1000, "Disconnected");
      } else if (connected && packet.type === PacketType.EVENT) {
        const [event, ...args] = packet.data;
        if (event === "disconnect") return;
        if (packet.id !== undefined) {
          args.push(() => sendPacket({ type: PacketType.ACK, id: packet.id, data: [] }));
        }
        handlers.get(event)?.(...args);
      }
    });
    ws.addEventListener("message", ({ data }) => {
      if (typeof data !== "string" || data.length > maxPayload) {
        return close(1009, "Invalid message size");
      }
      if (data === "3" && waitingForPong) {
        waitingForPong = false;
        clearTimeout(heartbeat);
        heartbeat = setTimeout(ping, pingInterval);
      } else if (data === "1") {
        close(1000, "Disconnected");
      } else if (/^4[012]/.test(data)) {
        try {
          decoder.add(data.slice(1));
        } catch {
          close(1007, "Invalid event");
        }
      }
    });
    send(`0${JSON.stringify({ sid: id, upgrades: [], pingInterval, pingTimeout, maxPayload })}`);
    heartbeat = setTimeout(ping, pingInterval);
  }
}
