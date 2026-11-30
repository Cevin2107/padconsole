import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { games, playableGameIds } from "../../packages/shared/registry";
import {
  maps,
  animals,
  neutral,
  supportsBots,
  award,
  type RoomView,
  type Input,
  type World,
  type Seat,
} from "../../packages/shared/model";
import { newWorld, tick } from "../../packages/shared/physics";

import { rules as colorRules } from "../../games/color-rush/config";
import { useSpawn, ranks } from "../../games/color-rush";
import { sumoRules } from "../../games/sumo-battle/config";
import { botInput, createBrain, type Brain } from "./bots";
import { cardCatalog } from "../../packages/cards/catalog";
import { cardActionSchema, cardSettingsSchema } from "../../packages/cards/protocol";
import {
  acceptCardMove,
  expireCardTurn,
  nextCards,
  playCardBotTurn,
  privateCards,
  publicCards,
  type CardMatch,
} from "./cards";

interface ArenaSocket {
  id: string;
  on(event: string, handler: (...args: unknown[]) => void): unknown;
  emit(event: string, payload: unknown): unknown;
  join(room: string): unknown;
}

interface Emitter {
  emit(event: string, payload: unknown): unknown;
  volatile: Pick<Emitter, "emit">;
}

interface ArenaTransport {
  to(target: string): Emitter;
  on(event: "connection", handler: (socket: ArenaSocket) => void): unknown;
}

export function createArena(
  io: ArenaTransport,
  joinUrl: (code: string, socket: ArenaSocket) => string,
) {
  interface Member extends Seat {
    brain?: Brain;
    token: string;
    socket: string;
    away: number;
    input: Input;
    seen: number;
    edges: number[];
    held: boolean;
  }
  interface Room {
    view: RoomView;
    host: string;
    hostSocket: string;
    members: Member[];
    world?: World;
    cards?: CardMatch;
    botCardAt?: number;
    dealAt?: number;
    countdown: number;
    idle: number;
    tileSent?: number;
    roundKey?: number;
    endAt?: number;
    shortSince?: number;
  }
  function tileUpdate(r: Room, full = false) {
    const grid = r.world?.territory;
    if (!grid || !r.hostSocket || (!full && r.tileSent === grid.revision))
      return;
    const tiles = full
      ? grid.tiles
      : grid.tiles.filter((t) => t.revision > (r.tileSent ?? 0));
    io.to(r.hostSocket).emit("tiles", {
      roundKey: r.world?.roundKey,
      revision: grid.revision,
      from: r.tileSent ?? 0,
      full,
      tiles,
    });
    r.tileSent = grid.revision;
  }
  function snapshot(r: Room) {
    const world = r.world!;
    if (!world.territory) {
      io.to(r.hostSocket).volatile.emit("world", world);
      return;
    }
    tileUpdate(
      r,
      Math.floor(world.t / colorRules.keyframeSeconds) !==
        Math.floor((world.t - 1 / 30) / colorRules.keyframeSeconds) &&
        world.t > 0,
    );
    io.to(r.hostSocket).volatile.emit("world", {
      ...world,
      territory: { ...world.territory, tiles: [] },
    });
  }
  const rooms = new Map<string, Room>();
  function announce(r: Room) {
    r.view.seats = r.members.map(({ id, name, ready, online, bot, avatar }) => ({
      id,
      name,
      ready,
      online,
      bot,
      avatar,
    }));
    io.to(r.view.code).emit("room", r.view);
  }
  function lobby(r: Room) {
    r.world = undefined;
    r.cards = undefined;
    r.view.cards = undefined;
    r.view.cardSettings = undefined;
    r.view.sumoResult = undefined;
    Object.assign(r.view, {
      phase: "LOBBY",
      paused: false,
      count: 0,
      leg: 0,
      round: 1,
      match: {},
      points: {},
      roundScore: {},
    });
    r.members = r.members.filter(
      (m) => m.online || Date.now() - m.away < 30000,
    );
    for (const m of r.members) m.ready = !!m.bot;
  }
  function updateCards(r: Room) {
    if (!r.cards) return;
    const table = publicCards(r.cards);
    r.botCardAt = Date.now() + 750;
    r.view.cards = table;
    if (table.done) {
      const earlyFinish = r.cards.mode.type === "poker" &&
        r.cards.mode.state.players.filter((p) => p.stack > 0).length < 2;
      r.view.phase = r.view.round >= r.view.rounds || earlyFinish ? "FINAL_RESULT" : "ROUND_RESULT";
      for (const p of table.players) {
        const bonus = (table.results ?? []).filter((entry) => entry.id === p.id).reduce((sum, entry) => sum + entry.points, 0);
        const place = p.place === undefined ? 0 : table.players.length - p.place;
        const points = p.stack ?? (r.view.cardSettings?.countCards ? 0 : place) + bonus;
        r.view.match[p.id] = p.stack === undefined ? (r.view.match[p.id] ?? 0) + points : points;
      }
    } else r.view.phase = "PLAYING";
    announce(r);
    for (const m of r.members) if (m.online && m.socket) sendHand(r, m);
  }
  function sendHand(r: Room, member: Member) {
    if (!r.cards || !r.view.cards) return;
    const hand = privateCards(r.cards, member.id);
    if (hand) io.to(member.socket).emit("cardHand", hand);
  }
  function startCards(r: Room, next = false) {
    const settings = r.view.cardSettings!;
    r.cards = nextCards(settings, r.members.map((m) => m.id), next ? r.cards : undefined);
    r.view.cards = undefined;
    r.view.phase = "COUNTDOWN";
    r.view.count = 2;
    r.dealAt = Date.now() + 1400;
  }
  function fresh(r: Room) {
    const v = r.view;
    r.world = newWorld(v.seats, v.map, randomInt(0x7fffffff), games[v.game]);
    v.territoryResult = undefined;
    if (r.world.territory) {
      r.world.limit = v.colorSeconds ?? colorRules.defaultDuration;
      r.world.roundKey = r.roundKey = (r.roundKey ?? 0) + 1;
      r.shortSince = undefined;
      useSpawn(r.world, v.round);
      for (const m of r.members)
        if (!m.token) r.world.territory.stats[m.id].dnf = true;
      tileUpdate(r, true);
    }
    v.phase = "COUNTDOWN";
    v.count = r.world.territory
      ? colorRules.countdown
      : v.game === "sumo"
        ? sumoRules.countdown
        : 3;
    r.countdown = v.count;
    v.paused = false;
    for (const m of r.members) {
      m.input = neutral();
      m.held = false;
      if (m.brain) {
        m.brain.thinkAt = 0;
        m.brain.target = undefined;
        m.brain.aim = neutral();
      }
    }
  }
  function endRound(r: Room) {
    const w = r.world!,
      v = r.view;
    const eligible = w.players.filter((p) => !w.territory?.stats[p.id].dnf);
    const ranking = award(eligible.map((p) => games[v.game].rank(p, w)));
    const values = w.players.map((p) => games[v.game].rank(p, w)),
      points = w.players.map((p) =>
        v.game === "sumo"
          ? Number(p.alive)
          : (ranking[eligible.indexOf(p)] ?? 0),
      );
    if (v.game === "sumo") {
      v.sumoResult ??= {};
      for (const p of w.players) {
        const prior = v.sumoResult[p.id] ?? { knockouts: 0, survived: 0 };
        v.sumoResult[p.id] = {
          knockouts: prior.knockouts + p.ko,
          survived: prior.survived + (p.alive ? w.t : p.outAt),
        };
      }
    }
    v.roundScore = {};
    w.players.forEach((p, i) => {
      v.roundScore[p.id] = points[i];
      v.match[p.id] = (v.match[p.id] || 0) + points[i];
    });
    if (games[v.game].team) {
      const teamRanks = award([0, 1].map((i) => values[i]));
      w.players.forEach((p, i) => {
        v.match[p.id] += teamRanks[i % 2] - points[i];
        v.roundScore[p.id] = teamRanks[i % 2];
      });
    }
    if (v.round === v.rounds) {
      const standings = games[v.game].team
        ? award([0, 1].map((i) => v.match[w.players[i].id]))
        : award(eligible.map((p) => v.match[p.id]));
      w.players.forEach(
        (p, i) =>
          (v.points[p.id] =
            (v.points[p.id] || 0) +
            (standings[games[v.game].team ? i % 2 : eligible.indexOf(p)] ?? 0)),
      );
    }
    v.phase =
      v.round === v.rounds && v.leg === v.queue.length - 1
        ? "FINAL_RESULT"
        : "ROUND_RESULT";
    announce(r);
  }
  const gameId = z.enum(playableGameIds);
  const config = z
    .object({
      queue: z
        .array(gameId)
        .min(1)
        .max(10)
        .refine((v) => [1, 3, 5, 10].includes(v.length)),
      map: z.enum(maps),
      rounds: z.number().int().min(1).max(5),
      colorSeconds: z
        .number()
        .refine((n) => colorRules.durations.some((d) => d === n))
        .optional(),
    })
    .strict()
    .refine(
      (v) =>
        !v.queue.includes("color") ||
        colorRules.rounds.some((n) => n === v.rounds),
    );
  const hello = z.discriminatedUnion("role", [
    z.object({
      role: z.literal("host"),
      code: z.string().max(5).optional(),
      token: z.string().uuid().optional(),
    }),
    z.object({
      role: z.literal("player"),
      code: z.string().regex(/^[A-Z2-9]{5}$/),
      name: z.string().trim().min(1).max(20),
      avatar: z.number().int().min(0).max(animals.length - 1).optional(),
      token: z.string().uuid().optional(),
    }),
  ]);
  const packet = z
    .object({
      x: z.number().min(-1).max(1),
      y: z.number().min(-1).max(1),
      action: z.boolean(),
      seq: z
        .number()
        .int()
        .nonnegative()
        .max(Number.MAX_SAFE_INTEGER)
        .optional(),
      sample: z
        .number()
        .int()
        .nonnegative()
        .max(Number.MAX_SAFE_INTEGER)
        .optional(),
    })
    .strict();
  function problem(s: ArenaSocket, msg: string) {
    s.emit("problem", msg);
  }
  io.on("connection", (s) => {
    let room: Room | undefined, member: Member | undefined;
    let sequence = -1;
    s.on("hello", (raw) => {
      if (room) return;
      const parse = hello.safeParse(raw);
      if (!parse.success) return problem(s, "Kiểm tra tên và mã phòng.");
      const h = parse.data;
      let r = h.code ? rooms.get(h.code) : undefined;
      if (h.role === "host") {
        if (h.code && (!r || r.host !== h.token))
          return problem(s, "Phòng đã đóng hoặc phiên chủ phòng hết hạn.");
        if (!r) {
          let code = "";
          do {
            code = Array.from(
              { length: 5 },
              () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[randomInt(32)],
            ).join("");
          } while (rooms.has(code));
          r = {
            host: randomUUID(),
            hostSocket: s.id,
            members: [],
            idle: Date.now(),
            countdown: 0,
            view: {
              code,
              url: joinUrl(code, s),
              game: "sumo",
              phase: "LOBBY",
              map: maps[0],
              round: 1,
              rounds: 3,
              leg: 0,
              queue: ["sumo"],
              paused: false,
              count: 0,
              seats: [],
              points: {},
              match: {},
              roundScore: {},
            },
          };
          rooms.set(code, r);
        }
        r.hostSocket = s.id;
      } else {
        if (!r) return problem(s, "Không tìm thấy phòng.");
        member = h.token
          ? r.members.find((m) => m.token === h.token)
          : undefined;
        if (
          h.token &&
          (!member || (!member.online && Date.now() - member.away >= 30000))
        )
          return problem(s, "Ghế đã hết hạn. Hãy vào lại phòng.");
        if (!member) {
          if (
            !["LOBBY", "GAME_SELECTION"].includes(r.view.phase) ||
            r.members.length >= 10
          )
            return problem(s, "Phòng đang chơi hoặc đã đủ 10 người.");
          if (
            r.members.some((m) => m.name.toLowerCase() === h.name.toLowerCase())
          )
            return problem(s, "Tên này đang được sử dụng.");
          let id = 0;
          while (r.members.some((m) => m.id === id)) id++;
          member = {
            id,
            name: h.name,
            avatar: h.avatar,
            token: randomUUID(),
            online: true,
            socket: s.id,
            away: 0,
            seen: 0,
            ready: false,
            input: neutral(),
            edges: [],
            held: false,
          };
          r.members.push(member);
        }
        member.socket = s.id;
        member.online = true;
        member.away = 0;
        member.input = neutral();
        member.held = false;
      }
      room = r;
      s.join(r.view.code);
      s.emit("seat", {
        code: r.view.code,
        token: member?.token || r.host,
        id: member?.id ?? -1,
      });
      announce(r);
      if (member) sendHand(r, member);
      if (!member && r.world?.territory) {
        tileUpdate(r, true);
        snapshot(r);
      }
    });
    s.on("syncTiles", () => {
      if (room?.hostSocket === s.id && room.world?.territory) {
        tileUpdate(room, true);
        snapshot(room);
      }
    });
    s.on("cardAction", (raw) => {
      if (!room?.cards || room.view.phase !== "PLAYING" || !member || member.socket !== s.id || !member.online) return;
      const action = cardActionSchema.safeParse(raw);
      if (!action.success) return s.emit("cardError", "Nước đi không hợp lệ.");
      try {
        acceptCardMove(room.cards, member.id, action.data);
        updateCards(room);
      } catch (error) {
        s.emit("cardError", error instanceof Error ? error.message : "Nước đi không hợp lệ.");
      }
    });
    s.on("pingTime", (ack: unknown) => {
      if (typeof ack === "function") ack();
    });
    s.on("ready", (v) => {
      if (
        room &&
        member?.socket === s.id &&
        typeof v === "boolean" &&
        ["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(room.view.phase)
      ) {
        member.ready = v;
        announce(room);
      }
    });
    s.on("input", (raw) => {
      if (
        !room ||
        !member ||
        member.socket !== s.id ||
        room.view.phase !== "PLAYING" ||
        room.view.paused
      )
        return;
      const now = performance.now();
      member.edges = member.edges.filter((t) => now - t < 1000);
      if (member.edges.length >= 30) return;
      const v = packet.safeParse(raw);
      if (!v.success) return;
      if (v.data.seq !== undefined) {
        if (v.data.seq <= sequence) return;
        sequence = v.data.seq;
      }
      member.edges.push(now);
      member.seen = now;
      const pressed = v.data.action && !member.held;
      member.held = v.data.action;
      member.input = { ...v.data, action: member.input.action || pressed };
    });
    s.on("command", (raw, payload) => {
      const r = room;
      if (!r || r.hostSocket !== s.id) return;
      const v = r.view;
      const cmd = z
        .enum([
          "select",
          "configure",
          "cardConfigure",
          "start",
          "pause",
          "resume",
          "restart",
          "next",
          "lobby",
          "rematch",
          "addBot",
          "removeBot",
        ])
        .safeParse(raw);
      if (!cmd.success) return;
      switch (cmd.data) {
        case "addBot": {
          if (!["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(v.phase))
            return;
          if (v.phase === "TUTORIAL" && !v.cardSettings && !v.queue.every(supportsBots))
            return problem(s, "Bot hiện chơi được Sumo Battle và Color Rush.");
          const maxSeats = v.cardSettings ? cardCatalog[v.cardSettings.game].max : 10;
          if (r.members.length >= maxSeats)
            return problem(s, `Phòng đã đủ ${maxSeats} người.`);
          let id = 0;
          while (r.members.some((m) => m.id === id)) id++;
          let name = "Bot " + (id + 1);
          while (
            r.members.some((m) => m.name.toLowerCase() === name.toLowerCase())
          )
            name += "•";
          r.members.push({
            id,
            name,
            bot: true,
            brain: createBrain(randomInt(0x7fffffff)),
            online: true,
            ready: true,
            token: randomUUID(),
            socket: "",
            away: 0,
            input: neutral(),
            seen: 0,
            edges: [],
            held: false,
          });
          break;
        }
        case "removeBot":
          if (
            !["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(v.phase) ||
            !Number.isInteger(payload)
          )
            return;
          r.members = r.members.filter((m) => !(m.bot && m.id === payload));
          break;
        case "select":
          if (v.phase !== "LOBBY") return;
          v.phase = "GAME_SELECTION";
          break;
        case "configure": {
          if (v.phase !== "GAME_SELECTION") return;
          const c = config.safeParse(payload);
          if (!c.success) return problem(s, "Cấu hình không hợp lệ.");
          Object.assign(v, c.data, {
            game: c.data.queue[0],
            phase: "TUTORIAL",
            match: {},
            points: {},
            roundScore: {},
            sumoResult: undefined,
            round: 1,
            leg: 0,
          });
          break;
        }
        case "cardConfigure": {
          if (v.phase !== "GAME_SELECTION") return;
          const settings = cardSettingsSchema.safeParse(payload);
          if (!settings.success) return problem(s, "Kiểm tra cấu hình bàn bài.");
          if (r.members.length > cardCatalog[settings.data.game].max)
            return problem(s, "Bàn bài vượt số ghế.");
          Object.assign(v, { cardSettings: settings.data, rounds: settings.data.rounds, phase: "TUTORIAL", round: 1, match: {} });
          break;
        }
        case "start":
          if (v.phase !== "TUTORIAL") return;
          if (
            r.members.length < 2 ||
            !r.members.every((m) => m.online && m.ready)
          )
            return problem(s, "Cần 2–10 người online và tất cả đã sẵn sàng.");
          if (v.cardSettings) startCards(r);
          else fresh(r);
          break;
        case "restart":
          if (v.cardSettings) return;
          if (!["PLAYING", "COUNTDOWN"].includes(v.phase)) return;
          fresh(r);
          break;
        case "pause":
          if (v.cardSettings) return;
          if (v.phase !== "PLAYING") return;
          v.paused = true;
          for (const m of r.members) {
            m.input = neutral();
            m.held = false;
          }
          break;
        case "resume":
          if (!v.paused) return;
          v.paused = false;
          v.phase = "COUNTDOWN";
          v.count = 3;
          r.countdown = 3;
          break;
        case "next":
          if (v.phase !== "ROUND_RESULT") return;
          if (v.cardSettings) {
            v.round++;
            startCards(r, true);
            break;
          }
          if (v.round < v.rounds) {
            v.round++;
            fresh(r);
          } else {
            v.leg++;
            v.round = 1;
            v.game = v.queue[v.leg];
            v.match = {};
            v.sumoResult = undefined;
            v.phase = "TUTORIAL";
            r.world = undefined;
          }
          break;
        case "rematch":
          if (v.phase !== "FINAL_RESULT") return;
          if (v.cardSettings) {
            v.phase = "TUTORIAL";
            v.round = 1;
            v.match = {};
            v.cards = undefined;
            r.cards = undefined;
            break;
          }
          Object.assign(v, {
            phase: "TUTORIAL",
            round: 1,
            leg: 0,
            game: v.queue[0],
            match: {},
            points: {},
            roundScore: {},
            sumoResult: undefined,
          });
          r.world = undefined;
          break;
        case "lobby":
          lobby(r);
          break;
      }
      announce(r);
    });
    s.on("disconnect", () => {
      if (!room) return;
      if (member?.socket === s.id) {
        member.online = false;
        member.away = Date.now();
        member.input = neutral();
        member.held = false;
        const body = room.world?.players.find((p) => p.id === member?.id);
        if (body && (room.world?.territory || room.view.game === "sumo")) {
          body.online = false;
          body.vx = body.vy = body.dash = 0;
        }
      }
      if (room.hostSocket === s.id) {
        room.hostSocket = "";
        if (room.view.phase === "PLAYING" && !room.view.cardSettings) room.view.paused = true;
      }
      room.idle = Date.now();
      announce(room);
    });
  });
  let last = performance.now(),
    acc = 0,
    step = 0;
  function advance() {
    const now = performance.now();
    acc += Math.min((now - last) / 1000, 0.2);
    last = now;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      step++;
      for (const [code, r] of rooms) {
        const v = r.view;
        if (step % 60 === 0) {
          if (
            !r.hostSocket &&
            !r.members.some((m) => m.online && !m.bot) &&
            Date.now() - r.idle > 30000
          ) {
            rooms.delete(code);
            continue;
          }
          if (
            r.members.some(
              (m) => !m.online && m.token && Date.now() - m.away >= 30000,
            )
          ) {
            if (["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(v.phase)) {
              r.members = r.members.filter(
                (m) => m.online || Date.now() - m.away < 30000,
              );
            } else
              for (const m of r.members.filter(
                (m) => !m.online && Date.now() - m.away >= 30000,
              )) {
                m.token = "";
                const p = r.world?.players.find((p) => p.id === m.id);
                if (p && p.alive) {
                  if (r.world?.territory)
                    r.world.territory.stats[p.id].dnf = true;
                  p.alive = false;
                  p.outAt = r.world!.t;
                }
              }
            announce(r);
          }
        }
        if (v.cardSettings) {
          if (r.cards && step % 6 === 0) {
            if (v.phase === "COUNTDOWN" && Date.now() >= (r.dealAt ?? 0)) {
              r.cards.deadline = v.cardSettings.timer ? Date.now() + v.cardSettings.timer * 1000 : 0;
              updateCards(r);
            } else if (v.phase === "PLAYING") {
              const actorId = r.cards.mode.state.actor;
              const actor = r.members.find((member) => member.id === actorId);
              if (actor?.bot) {
                if (Date.now() >= (r.botCardAt ?? 0) && playCardBotTurn(r.cards))
                  updateCards(r);
              } else if (expireCardTurn(r.cards, !!actor && !actor.online && Date.now() - actor.away >= 30000)) {
                updateCards(r);
              }
            }
          }
          continue;
        }
        if (r.world?.territory && ["PLAYING", "COUNTDOWN"].includes(v.phase)) {
          if (r.members.filter((m) => m.online).length >= 2)
            r.shortSince = undefined;
          else r.shortSince ??= Date.now();
          if (r.shortSince && Date.now() - r.shortSince >= 30000) {
            v.territoryResult = {
              board: r.world.territory,
              scores: {},
              comeback: [],
              aborted: true,
            };
            v.phase = "FINAL_RESULT";
            v.paused = false;
            announce(r);
            continue;
          }
        }
        if (v.phase === "TIME_UP") {
          if (Date.now() >= (r.endAt ?? 0)) endRound(r);
          continue;
        }
        if (v.paused) {
          if (r.world && step % 30 === 0) snapshot(r);
          continue;
        }
        if (v.phase === "COUNTDOWN") {
          if (r.world && step % 2 === 0) snapshot(r);
          r.countdown -= 1 / 60;
          const n = Math.max(0, Math.ceil(r.countdown));
          if (v.count !== n) {
            v.count = n;
            if (!n) v.phase = "PLAYING";
            announce(r);
          }
        } else if (v.phase === "PLAYING" && r.world) {
          for (const p of r.world.players)
            p.online = r.members.some((m) => m.id === p.id && m.online);
          const world = r.world;
          const inputs = new Map(
            r.members.map((m) => [
              m.id,
              m.brain
                ? botInput(
                    v.game,
                    world,
                    world.players.find((p) => p.id === m.id)!,
                    m.brain,
                  )
                : m.online && now - m.seen < 500
                  ? m.input
                  : neutral(),
            ]),
          );
          tick(r.world, games[v.game], inputs);
          for (const m of r.members) m.input.action = false;
          if (step % 2 === 0 || r.world.done) {
            snapshot(r);
            const current = r.world.territory ? ranks(r.world) : undefined;
            for (const p of r.world.players) {
              const m = r.members.find((m) => m.id === p.id);
              if (m?.online && !m.bot)
                io.to(m.socket).volatile.emit("hud", {
                  cool: p.cool,
                  alive: p.alive,
                  item: p.shield
                    ? "Khiên"
                    : p.heavy
                      ? "Nặng"
                      : p.boost
                        ? "Tăng tốc"
                        : "",
                  t: r.world.t,
                  ...(v.game === "sumo"
                    ? { score: v.match[p.id] ?? 0, impact: p.hit }
                    : {}),
                  ...(r.world.territory
                    ? {
                        owned: r.world.territory.stats[p.id].owned,
                        score: p.score,
                        rank: current?.[p.id],
                        total: r.world.territory.cols * r.world.territory.rows,
                        remaining: Math.ceil(r.world.limit - r.world.t),
                      }
                    : {}),
                });
            }
          }
          if (r.world.done) {
            if (r.world.territory) {
              const current = ranks(r.world);
              const stats = r.world.territory.stats;
              const changes = r.world.players
                .filter((p) => !stats[p.id].dnf)
                .map((p) => [p.id, stats[p.id].lateRank - current[p.id]]);
              const best = Math.max(0, ...changes.map(([, change]) => change));
              v.territoryResult = {
                board: r.world.territory,
                scores: Object.fromEntries(
                  r.world.players.map((p) => [p.id, p.score]),
                ),
                comeback: changes
                  .filter(([, change]) => change > 0 && change === best)
                  .map(([id]) => id),
                aborted: false,
              };
              v.phase = "TIME_UP";
              r.endAt = Date.now() + colorRules.endHold * 1000;
              announce(r);
            } else if (v.game === "sumo") {
              v.phase = "TIME_UP";
              r.endAt = Date.now() + sumoRules.revealSeconds * 1000;
              announce(r);
            } else endRound(r);
          }
        }
      }
    }
  }
  return {
    hasRoom: (code: string) => rooms.has(code),
    hasRooms: () => rooms.size > 0,
    advance,
  };
}
