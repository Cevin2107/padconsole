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
    const broadcast = (volatile) => (event, payload) => {
      const recipients = this.peers.has(target)
        ? [this.peers.get(target)]
        : [...this.peers.values()].filter((peer) => peer.room === target);
      for (const peer of recipients) peer.emit(event, payload, volatile);
    };
    return { emit: broadcast(false), volatile: { emit: broadcast(true) } };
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
      if (closed || ws.readyState !== WebSocket.OPEN) return;
      try {
        ws.send(data);
      } catch {
        close(1011, "Send failed");
      }
    };
    const sendPacket = (packet) => {
      for (const frame of encoder.encode({ nsp: "/", ...packet })) send(`4${frame}`);
    };
    const peer = {
      id,
      origin,
      room: undefined,
      on: (event, handler) => handlers.set(event, handler),
      emit: (event, payload, volatile = false) => {
        if (closed || (volatile && ws.bufferedAmount > 128 * 1024)) return;
        sendPacket({ type: PacketType.EVENT, data: [event, payload] });
      },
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
      try {
        if (ws.readyState === WebSocket.OPEN) ws.close(code, reason);
      } catch {
        // The remote side can close between the state check and close().
      }
    };
    const ping = () => {
      waitingForPong = true;
      send("2");
      if (!closed) heartbeat = setTimeout(() => close(1001, "Ping timeout"), pingTimeout);
    };

    this.peers.set(id, peer);
    ws.addEventListener("close", cleanup);
    ws.addEventListener("error", () => close(1011, "Connection error"));
    let decoded;
    decoder.on("decoded", (packet) => { decoded = packet; });
    const dispatch = (packet) => {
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
          args.push((...data) => sendPacket({ type: PacketType.ACK, id: packet.id, data }));
        }
        handlers.get(event)?.(...args);
      }
    };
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
          return close(1007, "Invalid event");
        }
        const packet = decoded;
        decoded = undefined;
        if (packet) {
          try {
            dispatch(packet);
          } catch (error) {
            console.error("Arena event failed", packet.data?.[0], error);
          }
        }
      }
    });
    send(`0${JSON.stringify({ sid: id, upgrades: [], pingInterval, pingTimeout, maxPayload })}`);
    if (!closed) heartbeat = setTimeout(ping, pingInterval);
  }
}
