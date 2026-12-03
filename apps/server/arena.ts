import { advanceBird, birdAction, birdLeaders, createBirdRound, regularRounds, type BirdMatch, type Entry } from "../../games/bird-count";
import { randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { games, playableGameIds } from "../../packages/shared/registry";
import {
  maps,
  animals,
  neutral,
  supportsBots,
  roomCapacity,
  isPartyWaiting,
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
import { zombieAdvance, zombieChoice } from "../../games/zombie-survival";
import { captureHud, captureResults, setupCapture } from "../../games/crown-capture";
import { parkHud, setupPark } from "../../games/animal-park";
import { parkWorld, parkWorlds } from "../../games/animal-park/levels";
import { crownMaps } from "../../games/crown-capture/maps";
import { setupSymbol, symbolHud, symbolResults } from "../../games/symbol-survival";
import { difficulties as symbolDifficulties, maps as symbolMaps, type SymbolSettings } from "../../games/symbol-survival/config";
import { giftHud, setupGift, giftResults } from "../../games/gift-thief";
import { giftMaps } from "../../games/gift-thief/maps";
import { kitchenHud, setupKitchen } from "../../games/animal-kitchen";
import { kitchens, modes, type KitchenMode } from "../../games/animal-kitchen/config";
import { forkliftHud } from "../../games/forklift-frenzy";
import { setupKart } from "../../games/animal-kart";
import { balancedTeams, footballHud, setupFootball, type FieldSkill } from "../../games/animal-football";
import { stadiums, type FootballMode } from "../../games/animal-football/config";
import { chooseTrack, laps as kartLaps, votingTracks } from "../../games/animal-kart/tracks";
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
  request?: { socket: { localAddress?: string } };
  on(event: string, handler: (...args: unknown[]) => void): unknown;
  emit(event: string, payload: unknown): unknown;
  join(room: string): unknown;
  leave(room: string): unknown;
}

interface Emitter {
  emit(event: string, payload: unknown): unknown;
  volatile: Pick<Emitter, "emit">;
}

interface ArenaTransport {
  to(target: string): Emitter;
  on(event: "connection", handler: (socket: ArenaSocket) => void): unknown;
}

const configuredCapacity = (view: RoomView) => view.cardSettings
  ? cardCatalog[view.cardSettings.game].max
  : Math.min(...view.queue.map((id) => games[id].max));

const lobbyGraceMs = 30_000;
const matchGraceMs = 120_000;
const inputTimeoutMs = 500;
const reviveInputTimeoutMs = 800;
const reconnectGrace = (phase: RoomView["phase"]) =>
  isPartyWaiting(phase) ? lobbyGraceMs : matchGraceMs;

export function createArena(
  io: ArenaTransport,
  joinUrl: (code: string, socket: ArenaSocket) => string,
) {
  interface Member extends Seat {
    detach?: (message?: string) => void;
    pingAt?: number;
    brain?: Brain;
    token: string;
    socket: string;
    away: number;
    input: Input;
    seen: number;
    inputBudget?: { at: number; tokens: number };
    held: boolean;
    footballSkillDown?: boolean;
    giftItemDown?: boolean;
  }
  interface Room {
    bird?: BirdMatch;
    pingChanged?: boolean;
    view: RoomView;
    host: string;
    hostSocket: string;
    reconnectPause?: boolean;
    members: Member[];
    world?: World;
    cards?: CardMatch;
    botCardAt?: number;
    dealAt?: number;
    cardPausedAt?: number;
    countdown: number;
    idle: number;
    tileSent?: number;
    tileKeyframe?: number;
    roundKey?: number;
    endAt?: number;
    shortSince?: number;
    lineupAt?: number;
    footballNextSkills?: Record<number, FieldSkill | undefined>;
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
  function snapshot(r: Room, reliable = false) {
    if (!r.hostSocket) return;
    const world = r.world!;
    const recipient = io.to(r.hostSocket);
    const channel = reliable ? recipient : recipient.volatile;
    const f = world.football;
    if (f?.replay) {
      const i = Math.min(f.replay.length - 1, Math.floor((world.t - f.replayAt) / 3 * f.replay.length));
      channel.emit("world", {
        ...world, football: { ...f, replay: i >= 0 ? [f.replay[i]] : undefined },
      });
      return;
    }
    if (!world.territory) {
      channel.emit("world", world);
      return;
    }
    const keyframe = Math.floor(world.t / colorRules.keyframeSeconds);
    tileUpdate(r, keyframe !== r.tileKeyframe && keyframe > 0);
    r.tileKeyframe = keyframe;
    channel.emit("world", {
      ...world,
      territory: { ...world.territory, tiles: [] },
    });
  }
  const rooms = new Map<string, Room>();
  function addRoomBot(r: Room) {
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
      held: false,
    });
  }
  function announce(r: Room) {
    r.pingChanged = false;
    r.view.seats = r.members.map(({ id, name, ready, online, bot, avatar, ping }) => ({
      id,
      name,
      ready,
      online,
      bot,
      avatar,
      ping: online ? ping : undefined,
    }));
    io.to(r.view.code).emit("room", r.view);
  }
  function removePlayer(r: Room, player: Member, message: string) {
    r.members = r.members.filter((m) => m !== player);
    player.detach?.(message);
    announce(r);
  }
  function leaveGame(r: Room) {
    r.bird = r.view.bird = undefined;
    r.view.kitchenPractice = undefined;
    r.view.kitchenMap = undefined;
    r.view.kitchenMode = undefined;
    r.view.kitchenResult = undefined;
    r.view.football = undefined;
    r.footballNextSkills = undefined;
    r.view.footballResult = undefined;
    r.view.mapVote = undefined;
    r.view.kartMap = undefined;
    r.view.kartResult = undefined;
    r.view.forkliftResult = undefined;
    r.view.zombieResult = undefined;
    r.world = undefined;
    r.cards = undefined;
    r.cardPausedAt = undefined;
    r.view.cards = undefined;
    r.view.cardSettings = undefined;
    r.view.sumoResult = undefined;
    Object.assign(r.view, {
      phase: "GAME_SELECTION",
      paused: false,
      count: 0,
      leg: 0,
      round: 1,
      match: {},
      points: {},
      roundScore: {},
    });
    r.members = r.members.filter(
      (m) => m.online || Date.now() - m.away < lobbyGraceMs,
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
    r.cardPausedAt = undefined;
    r.view.phase = "COUNTDOWN";
    r.view.count = 2;
    r.dealAt = Date.now() + 1400;
  }
  function openBirdRound(r: Room, round: number, entries: Entry[], eligible: number[]) {
    r.world = undefined;
    r.view.round = round;
    r.view.phase = "COUNTDOWN";
    r.view.paused = false;
    r.bird = createBirdRound(randomUUID(), round, entries, eligible,
      () => randomInt(0x1000000) / 0x1000000, r.members.filter(m => m.bot).map(m => m.id));
    r.view.bird = r.bird.view;
    if (r.hostSocket) io.to(r.hostSocket).emit("birdFlock", r.bird.flock);
  }
  function fresh(r: Room) {
    if (r.view.game === "bird-count") {
      const entries = r.bird?.view.entries ?? r.members.map(m => ({ id: m.id, points: 0, count: 0 }));
      openBirdRound(r, r.bird?.view.round ?? 1, entries, r.bird?.view.eligible ?? entries.map(e => e.id));
      return;
    }
    const nextSkills = r.footballNextSkills;
    r.footballNextSkills = undefined;
    const v = r.view;
    v.tagResult = undefined;
    v.zombieResult = undefined;
    r.world = newWorld(v.seats, v.map, randomInt(0x7fffffff), games[v.game]);
    if (r.world.park) { setupPark(r.world, v.parkStart, undefined, false, v.parkWorld); v.parkResult = undefined; }
    if (r.world.capture) { setupCapture(r.world, v.captureMap); v.captureResult = undefined; }
    if (r.world.symbol && v.symbolSettings) setupSymbol(r.world, v.symbolSettings);
    v.symbolResult = undefined;
    if (r.world.gift) { setupGift(r.world, v.giftMap); v.giftResult = undefined; }
    if (r.world.kitchen) {
      setupKitchen(r.world, v.kitchenMap, v.kitchenMode, v.kitchenPractice);
      v.kitchenResult = undefined;
    }
    if (r.world.football && v.football) {
      setupFootball(r.world, v.football);
      if (nextSkills) {
        for (const [id, player] of Object.entries(r.world.football.players)) {
          player.skill = nextSkills[Number(id)];
        }
      }
      v.footballResult = undefined;
    }
    if (r.world.kart) {
      setupKart(r.world, v.kartMap ?? chooseTrack({}, v.seats.length, Math.random));
      v.kartMap = r.world.kart.map;
      v.kartResult = undefined;
    }
    v.territoryResult = undefined;
    r.world.roundKey = v.roundKey = r.roundKey = (r.roundKey ?? 0) + 1;
    if (r.world.territory) {
      r.world.limit = v.colorSeconds ?? colorRules.defaultDuration;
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
      m.footballSkillDown = false;
      if (m.brain) {
        m.brain.thinkAt = 0;
        m.brain.target = undefined;
        m.brain.aim = neutral();
      }
    }
  }
  function resetControls(r: Room) {
    for (const member of r.members) {
      member.input = neutral();
      member.held = false;
      member.footballSkillDown = false;
      member.seen = -Infinity;
    }
    if (r.world?.capture) for (const fighter of Object.values(r.world.capture.fighters)) {
      fighter.charge = fighter.queued = undefined;
    }
    if (r.world?.football) for (const player of Object.values(r.world.football.players)) {
      player.held = false;
      player.charge = 0;
    }
  }
  function startVote(r: Room) {
    r.world = undefined;
    const options = r.view.game === "crown-capture" ? crownMaps.map(map => map.id) : r.view.game === "gift-thief" ? giftMaps.map(map => map.id) : r.view.game === "animal-kitchen" ? kitchens.map(kitchen => kitchen.id) : r.view.game === "animal-football" ? [...stadiums.map((s)=>s.id), "random"] : r.view.game === "sumo" ? [...maps] : votingTracks(r.members.length)
      .filter((track) => track.max >= r.members.length).map((track) => track.id);
    r.view.mapVote = { until: Date.now() + (r.view.game === "animal-kitchen" ? 20000 : ["animal-football", "gift-thief", "crown-capture"].includes(r.view.game) ? 15000 : 10000), options, votes: {} };
    r.view.phase = "MAP_VOTE";
  }
  function revealVote(r: Room, ballot: NonNullable<RoomView["mapVote"]>) {
    const totals = new Map(ballot.options.map((id) => [id, 0]));
    for (const vote of Object.values(ballot.votes)) totals.set(vote, (totals.get(vote) ?? 0) + 1);
    const highest = Math.max(...totals.values());
    const winners = ballot.options.filter((id) => totals.get(id) === highest);
    ballot.winner = r.view.game === "crown-capture" && highest === 0 ? crownMaps[0].id : winners[randomInt(winners.length)];
    if (r.view.game === "animal-football" && ballot.winner === "random") ballot.winner = stadiums[randomInt(stadiums.length)].id;
    ballot.until = Date.now() + 1200;
    if (r.view.game === "sumo") r.view.map = maps.find((map) => map === ballot.winner)!;
    else if (r.view.game === "animal-football") r.view.football!.stadium = ballot.winner;
    else if (r.view.game === "animal-kitchen") r.view.kitchenMap = ballot.winner;
    else if (r.view.game === "crown-capture") r.view.captureMap = ballot.winner;
    else if (r.view.game === "gift-thief") r.view.giftMap = ballot.winner;
    else r.view.kartMap = ballot.winner;
    announce(r);
  }
  function endRound(r: Room) {
    const w = r.world!,
      v = r.view;
    if (w.capture) v.captureResult = captureResults(w);
    if (w.park) v.parkResult = { complete: w.park.transition?.kind === "clear" && w.park.index === parkWorld(w.park.world).levels.length - 1,
      cleared: w.park.cleared, tries: w.park.totalTries, seconds: w.t };
    if (w.symbol) v.symbolResult = symbolResults(w);
    if (w.gift) v.giftResult = giftResults(w);
    if (w.kitchen) {
      const { map, mode, kitchens, chefs } = w.kitchen;
      v.kitchenResult = { map, mode, teams: kitchens.map(room => room.stats),
        chefs: Object.fromEntries(Object.entries(chefs).map(([id, { team, prep, cook, wash, serve, fire }]) => [id, { team, prep, cook, wash, serve, fire }])) };
    }
    if (w.football) {
      v.footballResult = { score: w.football.score, players: w.football.players, elapsed: w.football.elapsed };
      r.footballNextSkills = Object.fromEntries(Object.entries(w.football.players).map(([id, p]) => [
        id, p.skill ?? (p.skillBoost === -1 ? "strike" : undefined),
      ]));
    }
    if (w.zombie) {
      const z = w.zombie;
      const awards: [string, (p: World["players"][number]) => number][] = [
        ["Zombie Slayer", p => p.score], ["Guardian Angel", p => z.party[p.id].saves],
        ["Team Doctor", p => Math.round(z.party[p.id].healed)], ["Heavy Hitter", p => Math.round(z.party[p.id].damage)],
        ["Survivor", p => -p.ko], ["MVP", p => Math.round(p.score * 10 + z.party[p.id].saves * 60 + z.party[p.id].healed / 3 + z.party[p.id].damage / 10)],
      ];
      v.zombieResult = { outcome: z.outcome ?? "defeat", map: z.map, wave: z.wave, kills: z.kills, awards: awards.map(([title, metric]) => {
        const best = w.players.reduce((a,b) => metric(a) >= metric(b) ? a : b);
        return { title, id: best.id, value: title === "Survivor" ? -metric(best) : metric(best) };
      }) };
    }
    if (w.forklift) v.forkliftResult = w.players.map(p => ({
      id: p.id, rank: forkliftHud(w, p.id).rank, score: w.forklift!.trucks[p.id].totalPoints, delivered: w.forklift!.trucks[p.id].totalDelivered,
    })).sort((a, b) => a.rank - b.rank);
    if (w.kart) v.kartResult = { at: w.t, cars: Object.values(w.kart.cars).sort((a,b)=>a.rank-b.rank) };
    if (w.tag) {
      const order = [...w.players].sort((a, b) => Number(b.alive) - Number(a.alive) || b.outAt - a.outAt).map((p) => p.id);
      v.tagResult = { winner: order[0], order, passes: w.tag.passes };
    }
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
      map: z.enum(maps).optional(),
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
      shoot: z.boolean().optional(),
      forkUp: z.boolean().optional(),
      forkDown: z.boolean().optional(),
      forkFling: z.boolean().optional(),
      forkBoost: z.boolean().optional(),
      forkReset: z.boolean().optional(),
      giftItem: z.boolean().optional(),
      kitchenWork: z.boolean().optional(),
      cancelShot: z.boolean().optional(),
      footballSkill: z.boolean().optional(),
      sprint: z.boolean().optional(),
      gas: z.boolean().optional(),
      brake: z.boolean().optional(),
      drift: z.boolean().optional(),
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
        if (r.reconnectPause) {
          r.reconnectPause = false;
          r.view.paused = false;
        }
      } else {
        if (!r) return problem(s, "Không tìm thấy phòng.");
        member = h.token
          ? r.members.find((m) => m.token === h.token)
          : undefined;
        if (
          h.token &&
          (!member || (!member.online && Date.now() - member.away >= reconnectGrace(r.view.phase)))
        )
          return problem(s, "Ghế đã hết hạn. Hãy vào lại phòng.");
        if (!member) {
          const maxSeats = r.view.phase === "TUTORIAL" ? configuredCapacity(r.view) : roomCapacity;
          if (
            !["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(r.view.phase) ||
            r.members.length >= maxSeats
          )
            return problem(s, "Phòng đang chơi hoặc đã đủ 12 người.");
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
            held: false,
          };
          r.members.push(member);
        }
        member.detach?.();
        member.socket = s.id;
        member.online = true;
        member.away = 0;
        member.input = neutral();
        member.inputBudget = undefined;
        member.seen = -Infinity;
        member.held = false;
        member.footballSkillDown = false;
        member.giftItemDown = false;
        member.ping = member.pingAt = undefined;
        const code = r.view.code;
        member.detach = (message) => {
          s.leave(code);
          room = member = undefined;
          sequence = -1;
          if (message) s.emit("roomLeft", message);
        };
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
      if (!member && r.world) {
        tileUpdate(r, true);
        snapshot(r, true);
      }
    });
    s.on("syncTiles", () => {
      if (room?.hostSocket === s.id && room.world?.territory) {
        tileUpdate(room, true);
        snapshot(room);
      }
    });
    s.on("syncBirdFlock", () => {
      if (room?.hostSocket === s.id && room.bird) s.emit("birdFlock", room.bird.flock);
    });
    const birdPacket = z.object({ key: z.string().uuid(), count: z.number().int().min(0).max(60), confirm: z.boolean() });
    s.on("birdAction", raw => {
      if (!room?.bird || room.view.paused || member?.socket !== s.id) return;
      const packet = birdPacket.safeParse(raw);
      if (!packet.success || packet.data.key !== room.bird.view.key) return;
      if (birdAction(room.bird, member.id, packet.data.count, packet.data.confirm)) {
        if (room.bird.view.stage === "reveal") room.view.phase = "ROUND_RESULT";
        announce(room);
      }
    });
    s.on("cardAction", (raw) => {
      if (!room?.cards || room.view.phase !== "PLAYING" || room.view.paused || !member || member.socket !== s.id || !member.online) return;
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
    s.on("reportPing", (ping) => {
      if (!room || member?.socket !== s.id || typeof ping !== "number" ||
          !Number.isInteger(ping) || ping < 0 || ping > 2000) return;
      const now = Date.now();
      if (now - (member.pingAt ?? 0) < 1000) return;
      member.pingAt = now;
      if (member.ping === ping) return;
      member.ping = ping;
      room.pingChanged = true;
    });
    s.on("leaveRoom", () => {
      if (!room || member?.socket !== s.id || !isPartyWaiting(room.view.phase)) return;
      removePlayer(room, member, "Bạn đã rời phòng.");
    });
    s.on("ready", (v) => {
      if (
        room &&
        member?.socket === s.id &&
        typeof v === "boolean" &&
        ["LOBBY", "GAME_SELECTION", "TUTORIAL", "FOOTBALL_TEAMS"].includes(room.view.phase)
      ) {
        member.ready = v;
        announce(room);
      }
    });
    s.on("footballTeam", (team) => {
      if (!room || !member || !member.online || member.socket !== s.id || room.view.phase !== "FOOTBALL_TEAMS" || (team !== 0 && team !== 1)) return;
      room.view.football!.teams[member.id] = team;
      member.ready = false;
      announce(room);
    });
    s.on("mapVote", (raw) => {
      if (!room || !member || member.socket !== s.id || !member.online || room.view.phase !== "MAP_VOTE") return;
      const ballot = room.view.mapVote;
      if (!ballot || ballot.winner || Date.now() >= ballot.until || typeof raw !== "string" ||
          !ballot.options.includes(raw)) return;
      if (ballot.votes[member.id] === raw) return;
      ballot.votes[member.id] = raw;
      announce(room);
    });
    s.on("zombieChoice", (raw) => {
      if (!room?.world?.zombie || room.view.phase !== "PLAYING" || room.view.paused || !member?.online || member.socket !== s.id) return;
      const packet = z.object({ stage: z.string().max(12), choice: z.number().int().min(0).max(13) }).safeParse(raw);
      if (packet.success && packet.data.stage === room.world.zombie.stage) zombieChoice(room.world, member.id, packet.data.choice);
    });
    s.on("zombieAdvance", (value) => {
      if (!room?.world?.zombie || room.hostSocket !== s.id || room.view.phase !== "PLAYING" || room.view.paused) return;
      if (value !== undefined && value !== null && typeof value !== "number") return;
      zombieAdvance(room.world, typeof value === "number" ? value : undefined);
    });
    s.on("zombieReplay", (changeMap) => {
      const r = room;
      if (!r?.world?.zombie || r.hostSocket !== s.id || r.view.phase !== "FINAL_RESULT" || r.view.queue.length !== 1 || typeof changeMap !== "boolean") return;
      if (r.members.filter(member => member.online).length < 2) return problem(s, "Cần ít nhất 2 người online để tái đấu.");
      const previous = r.world.zombie;
      Object.assign(r.view, { round: 1, leg: 0, match: {}, points: {}, roundScore: {} });
      fresh(r);
      const next = r.world.zombie!;
      if (!changeMap) {
        next.map = previous.map;
        next.difficulty = previous.difficulty;
        next.stage = "weapons";
        next.until = 15;
        for (const id of Object.keys(next.party).map(Number)) next.party[id].weapon = previous.party[id]?.weapon ?? 0;
      }
      announce(r);
    });
    s.on("releaseControls", () => {
      if (!room || !member || member.socket !== s.id) return;
      member.input = neutral();
      member.held = false;
      member.footballSkillDown = false;
      member.giftItemDown = false;
      member.seen = -Infinity;
      const footballer = room.world?.football?.players[member.id];
      if (footballer) {
        footballer.held = false;
        footballer.charge = 0;
      }
      const fighter = room.world?.capture?.fighters[member.id];
      if (fighter) fighter.charge = fighter.queued = undefined;
    });
    s.on("input", (raw) => {
      if (
        !room ||
        !member ||
        member.socket !== s.id ||
        (room.view.phase !== "PLAYING" && !(room.view.phase === "COUNTDOWN" && room.world?.kart)) ||
        room.view.paused
      )
        return;
      const now = performance.now();
      // Allow normal press/release bursts and packets bunched by network jitter.
      const budget = member.inputBudget ?? { at: now, tokens: 12 };
      budget.tokens = Math.min(12, budget.tokens + (now - budget.at) * .032);
      budget.at = now;
      member.inputBudget = budget;
      if (budget.tokens < 1) return;
      budget.tokens--;
      const v = packet.safeParse(raw);
      if (!v.success) return;
      if (v.data.seq !== undefined) {
        if (v.data.seq <= sequence) return;
        sequence = v.data.seq;
      }
      if (now - member.seen >= inputTimeoutMs) {
        member.input = neutral();
        member.held = false;
        member.footballSkillDown = false;
        member.giftItemDown = false;
      }
      if (room.view.phase === "COUNTDOWN") {
        const car = room.world!.kart!.cars[member.id];
        if (room.world!.t === 0 && car && car.rocket === undefined && v.data.gas && !member.input.gas)
          car.rocket = room.countdown <= 0.68 ? 1 : -1;
        member.input = { ...v.data, action: false };
        member.seen = now;
        return;
      }
      member.seen = now;
      const pressed = v.data.action && !member.held;
      member.held = v.data.action;
      const footballer=room.world?.football?.players[member.id];
      const skillPressed = !!footballer && !!v.data.footballSkill && !member.footballSkillDown;
      member.footballSkillDown = !!v.data.footballSkill;
      const quickShot=!!footballer&&!footballer.held&&!!member.input.shoot&&!v.data.shoot&&!v.data.cancelShot;
      const cancelShot=!!footballer&&(member.input.cancelShot||v.data.cancelShot);
      const actionEdges = !!(room.world?.kitchen || room.world?.gift || room.world?.capture || room.world?.symbol);
      member.input = {
        ...v.data, action: member.input.action || pressed, cancelShot,
        footballSkill: member.input.footballSkill || skillPressed,
        giftItem: !!(room.world?.gift || room.world?.capture) && (member.input.giftItem || (v.data.giftItem && !member.giftItemDown)),
        quickShot: !cancelShot && (member.input.quickShot || quickShot),
        kitchenDash: actionEdges && (member.input.kitchenDash || (v.data.sprint && !member.input.sprint)),
        kitchenThrow: actionEdges && (member.input.kitchenThrow || (v.data.drift && !member.input.drift)),
      };
      member.giftItemDown = v.data.giftItem;
    });
    s.on("command", (raw, payload) => {
      const r = room;
      if (!r || r.hostSocket !== s.id) return;
      const v = r.view;
      const cmd = z
        .enum([
          "parkPick",
          "select",
          "configure",
          "cardConfigure",
          "start",
          "pause",
          "resume",
          "restart",
          "next",
          "lobby",
          "waitingRoom",
          "rematch",
          "addBot",
          "removeBot",
          "kickPlayer",
          "kartChangeMap",
          "kartRematch",
          "kitchenMode",
          "kitchenCook",
          "kitchenPractice",
          "kitchenExitPractice",
          "kitchenRematch",
          "kitchenChange",
          "footballShuffle",
          "footballAssign",
          "footballVote",
          "footballMode",
          "footballReplay",
          "footballPlay",
          "footballQuickStart",
          "finishMapVote",
          "giftChange",
          "symbolSettings",
        ])
        .safeParse(raw);
      if (!cmd.success) return;
      switch (cmd.data) {
        case "parkPick": {
          if (v.game !== "animal-park" || v.phase !== "TUTORIAL") return;
          const selection = z.object({ world: z.string(), stage: z.number().int().optional() }).safeParse(payload);
          if (!selection.success) return;
          const chapter = parkWorlds.find(world => world.id === selection.data.world);
          const stage = selection.data.stage ?? 0;
          if (!chapter || stage < 0 || stage >= chapter.levels.length) return;
          v.parkWorld = chapter.id;
          v.parkStart = stage;
          break;
        }
        case "symbolSettings": {
          if (v.game !== "symbol-survival" || v.phase !== "TUTORIAL") return;
          const settings = z.object({ map: z.string(), difficulty: z.string(), controllerSymbol: z.boolean() }).safeParse(payload);
          if (!settings.success || !Object.hasOwn(symbolMaps, settings.data.map) || !Object.hasOwn(symbolDifficulties, settings.data.difficulty)) return;
          v.symbolSettings = settings.data as SymbolSettings;
          break;
        }
        case "giftChange":
          if (v.game !== "gift-thief" || v.phase !== "FINAL_RESULT" || v.queue.length !== 1) return;
          v.round = 1;
          v.match = {};
          v.points = {};
          v.roundScore = {};
          startVote(r);
          break;
        case "finishMapVote":
          if (v.phase !== "MAP_VOTE" || !v.mapVote || v.mapVote.winner) return;
          revealVote(r, v.mapVote);
          return;
        case "addBot": {
          if (!["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(v.phase))
            return;
          if (v.phase === "TUTORIAL" && !v.cardSettings && !v.queue.every(supportsBots))
            return problem(s, "Game này chưa hỗ trợ bot.");
          const maxSeats = v.phase === "TUTORIAL" ? configuredCapacity(v) : roomCapacity;
          if (r.members.length >= maxSeats)
            return problem(s, `Phòng đã đủ ${maxSeats} người.`);
          addRoomBot(r);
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
        case "kickPlayer": {
          if (!isPartyWaiting(v.phase)) return;
          const player = r.members.find((m) => !m.bot && m.id === payload);
          if (player) removePlayer(r, player, "Chủ phòng đã mời bạn ra khỏi phòng.");
          return;
        }
        case "select":
          if (v.phase !== "LOBBY") return;
          v.phase = "GAME_SELECTION";
          break;
        case "configure": {
          if (v.phase !== "GAME_SELECTION") return;
          const c = config.safeParse(payload);
          if (!c.success) return problem(s, "Cấu hình không hợp lệ.");
          if (c.data.queue.includes("bird-count") && c.data.queue.length !== 1)
            return problem(s, "Bird Count là một trận riêng gồm 10 ván.");
          if (c.data.queue.some((id) => r.members.length > games[id].max))
            return problem(s, "Phòng vượt số ghế của một trò đã chọn.");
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
          if (v.game === "bird-count") v.rounds = regularRounds;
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
        case "footballQuickStart":
          if (v.phase !== "TUTORIAL" || v.game !== "animal-football" || v.cardSettings) return;
          if (!r.members.length || r.members.some(member => !member.online))
            return problem(s, "Cần ít nhất một cầu thủ đang kết nối và chờ những người mất kết nối quay lại.");
          if (r.members.length === 1) {
            addRoomBot(r);
            announce(r);
          }
          v.football = { teams: balancedTeams(r.members.map(member => member.id)), stadium: stadiums[0].id, mode: "classic", replay: true };
          fresh(r);
          break;
        case "start":
          if (v.phase !== "TUTORIAL") return;
          if (v.game === "animal-park" && !v.cardSettings && r.members.length === 1 &&
            r.members[0].online && r.members[0].ready && !r.members[0].bot) {
            addRoomBot(r);
            announce(r);
          }
          if (
            r.members.length < 2 ||
            !r.members.every((m) => m.online && m.ready)
          )
            return problem(s, "Cần ít nhất 2 người online và tất cả đã sẵn sàng.");
          if (v.cardSettings) startCards(r);
          else if (v.game === "animal-park" && (r.members.length > 8 || !r.members.some(m => !m.bot)))
            return problem(s, "Animal Park cần 2–8 ghế và ít nhất một người chơi.");
          else if (v.game === "animal-football") {
            const randomized = r.members.map(m=>m.id).sort((a,b)=>a-b);
            for(let i=randomized.length-1;i>0;i--){const j=randomInt(i+1);[randomized[i],randomized[j]]=[randomized[j],randomized[i]];}
            v.football={teams:balancedTeams(randomized),mode:"classic",replay:true};
            v.phase="FOOTBALL_TEAMS";
          }
          else if (v.game === "animal-kitchen") {
            if (v.kitchenMode === "battle" && (r.members.length < 4 || r.members.length % 2))
              return problem(s, "Đấu bếp cần số người chẵn từ 4 đến 12.");
            startVote(r);
          }
          else if (v.game === "animal-kart" || v.game === "sumo" || v.game === "gift-thief" || v.game === "crown-capture") startVote(r);
          else fresh(r);
          break;
        case "kitchenMode":
          if (v.game !== "animal-kitchen" || v.phase !== "TUTORIAL" ||
              typeof payload !== "string" || !Object.hasOwn(modes, payload)) return;
          v.kitchenMode = payload as KitchenMode;
          break;
        case "kitchenPractice":
        case "kitchenCook":
          if (v.game !== "animal-kitchen" || v.phase !== "KITCHEN_BRIEF") return;
          v.kitchenPractice = cmd.data === "kitchenPractice";
          fresh(r);
          break;
        case "kitchenExitPractice":
          if (v.game !== "animal-kitchen" || !v.kitchenPractice) return;
          v.kitchenPractice = false;
          v.paused = false;
          v.count = 0;
          v.phase = "KITCHEN_BRIEF";
          r.world = undefined;
          resetControls(r);
          break;
        case "kitchenRematch":
        case "kitchenChange":
          if (v.game !== "animal-kitchen" || v.phase !== "FINAL_RESULT" || v.queue.length !== 1) return;
          Object.assign(v, { round: 1, match: {}, points: {}, roundScore: {} });
          if (cmd.data === "kitchenChange") startVote(r);
          else fresh(r);
          break;
        case "footballShuffle": {
          if(v.phase!=="FOOTBALL_TEAMS" && !(v.phase==="FINAL_RESULT"&&v.game==="animal-football"&&v.queue.length===1))return;
          const ids=r.members.map(m=>m.id);
          for(let i=ids.length-1;i>0;i--){const j=randomInt(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
          v.football!.teams=balancedTeams(ids);
          if(v.phase==="FINAL_RESULT"){Object.assign(v,{round:1,match:{},points:{},roundScore:{}});v.phase="FOOTBALL_TEAMS";}
          break;
        }
        case "footballAssign":
          if(v.phase!=="FOOTBALL_TEAMS"||typeof payload!=="number"||!r.members.some(m=>m.id===payload))return;
          v.football!.teams[payload]=v.football!.teams[payload]===0?1:0;
          break;
        case "footballVote": {
          if(v.phase==="FINAL_RESULT"&&v.game==="animal-football"&&v.queue.length===1){
            Object.assign(v,{round:1,match:{},points:{},roundScore:{}});startVote(r);break;
          }
          if(v.phase!=="FOOTBALL_TEAMS")return;
          if(r.members.some(m=>!m.ready||!m.online))return problem(s,"Chờ các cầu thủ xác nhận sẵn sàng.");
          const blue=Object.values(v.football!.teams).filter(t=>t===0).length;
          if(Math.abs(blue*2-r.members.length)>1)return problem(s,"Chia hai đội chênh nhau tối đa một người.");
          startVote(r);break;
        }
        case "footballMode":
          if(v.phase!=="FOOTBALL_MODE"||!["classic","five","golden","chaos"].includes(String(payload)))return;
          v.football!.mode=payload as FootballMode;break;
        case "footballReplay":
          if(v.phase!=="FOOTBALL_MODE"||typeof payload!=="boolean")return;
          v.football!.replay=payload;break;
        case "footballPlay":
          if(v.phase==="FOOTBALL_MODE"){v.phase="FOOTBALL_LINEUP";r.lineupAt=Date.now()+2300;}
          else if(v.phase==="FINAL_RESULT"&&v.game==="animal-football"&&v.queue.length===1){
            Object.assign(v,{round:1,match:{},points:{},roundScore:{}});fresh(r);
          } else return;
          break;
        case "kartChangeMap":
        case "kartRematch":
          if (v.phase !== "FINAL_RESULT" || v.game !== "animal-kart" || v.queue.length !== 1) return;
          Object.assign(v, { round: 1, leg: 0, match: {}, points: {}, roundScore: {} });
          if (cmd.data === "kartChangeMap") startVote(r);
          else fresh(r);
          break;
        case "restart":
          if (v.cardSettings) return;
          if (!["PLAYING", "COUNTDOWN"].includes(v.phase)) return;
          fresh(r);
          break;
        case "pause":
          if (v.phase !== "PLAYING" || v.paused) return;
          v.paused = true;
          if (r.cards) {
            r.cardPausedAt = Date.now();
            break;
          }
          resetControls(r);
          if (r.world) snapshot(r, true);
          break;
        case "resume":
          if (!v.paused) return;
          v.paused = false;
          if (r.bird) break;
          if (r.cards && r.cardPausedAt !== undefined) {
            const elapsed = Date.now() - r.cardPausedAt;
            if (r.cards.deadline) r.cards.deadline += elapsed;
            if (r.botCardAt) r.botCardAt += elapsed;
            r.cardPausedAt = undefined;
            v.cards = publicCards(r.cards);
            break;
          }
          v.phase = "COUNTDOWN";
          v.count = 3;
          r.countdown = 3;
          break;
        case "next":
          if (v.phase !== "ROUND_RESULT") return;
          if (r.bird) return;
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
          r.bird = v.bird = undefined;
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
          if (v.phase === "LOBBY" || v.phase === "GAME_SELECTION") return;
          leaveGame(r);
          break;
        case "waitingRoom":
          if (v.phase !== "GAME_SELECTION") return;
          v.phase = "LOBBY";
          break;
      }
      announce(r);
    });
    s.on("disconnect", () => {
      if (!room) return;
      if (member?.socket === s.id) {
        member.detach = undefined;
        member.online = false;
        member.away = Date.now();
        member.input = neutral();
        member.inputBudget = undefined;
        member.held = false;
        member.footballSkillDown = false;
        const body = room.world?.players.find((p) => p.id === member?.id);
        if (body && (room.world?.territory || room.view.game === "sumo")) {
          body.online = false;
          body.vx = body.vy = body.dash = 0;
        }
      }
      if (room.hostSocket === s.id) {
        room.hostSocket = "";
        if (room.view.phase === "PLAYING" && !room.view.cardSettings && !room.view.paused) {
          room.reconnectPause = true;
          room.view.paused = true;
          resetControls(room);
        }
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
    const previousStep = step;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      step++;
      const finalStep = acc < 1 / 60;
      // Catch up physics without transmitting several old frames in one burst.
      const due = (period: number) => finalStep &&
        Math.floor(step / period) !== Math.floor(previousStep / period);
      for (const [code, r] of rooms) {
        const v = r.view;
        if (step % 60 === 0) {
          if (
            !r.hostSocket &&
            !r.members.some((m) => m.online && !m.bot) &&
            Date.now() - r.idle > reconnectGrace(v.phase)
          ) {
            rooms.delete(code);
            continue;
          }
          if (
            r.members.some(
              (m) => !m.online && m.token && Date.now() - m.away >= reconnectGrace(v.phase),
            )
          ) {
            if (["LOBBY", "GAME_SELECTION", "TUTORIAL"].includes(v.phase)) {
              r.members = r.members.filter(
                (m) => m.online || Date.now() - m.away < lobbyGraceMs,
              );
            } else
              for (const m of r.members.filter(
                (m) => !m.online && Date.now() - m.away >= reconnectGrace(v.phase),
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
            const field = r.world;
            if (field?.park && field.players.some(p => !p.alive) &&
              field.players.filter(p => p.alive && p.online).length >= 2) {
              field.players = field.players.filter(p => p.alive);
              r.members = r.members.filter(m => field.players.some(p => p.id === m.id));
              setupPark(field, field.park.index, field.park, true);
              resetControls(r);
            }
            announce(r);
          }
          if (isPartyWaiting(v.phase)) {
            const now = Date.now();
            for (const seat of r.members) {
              if (seat.ping !== undefined && now - (seat.pingAt ?? 0) > 7000) {
                seat.ping = undefined;
                r.pingChanged = true;
              }
            }
            if (r.pingChanged) announce(r);
          }
        }
        if (r.bird) {
          const match = r.bird;
          if (!v.paused && match.view.stage !== "final") {
            const previous = match.view.stage;
            advanceBird(match, 1 / 60);
            const bird = match.view;
            if (bird.stage === "reveal" && bird.left <= 1e-6) {
              const leaders = birdLeaders(bird.entries);
              if (bird.round >= regularRounds && (leaders.length === 1 || (bird.round > regularRounds && bird.winner !== undefined))) {
                bird.stage = "final";
                v.phase = "FINAL_RESULT";
              } else {
                openBirdRound(r, bird.round + 1, bird.entries, bird.round >= regularRounds ? leaders : bird.eligible);
              }
              announce(r);
            } else if (previous !== bird.stage || due(12)) {
              v.phase = bird.stage === "ready" ? "COUNTDOWN" : bird.stage === "count" ? "PLAYING" : "ROUND_RESULT";
              announce(r);
            }
          }
          continue;
        }
        if (v.cardSettings) {
          if (r.cards && !v.paused && step % 6 === 0) {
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
        if (v.phase === "MAP_VOTE") {
          const ballot = v.mapVote;
          if (ballot && Date.now() >= ballot.until) {
            if (!ballot.winner) revealVote(r, ballot);
            else {
              v.mapVote = undefined;
              if (v.game === "animal-kitchen") v.phase = "KITCHEN_BRIEF";
              else if (v.game === "gift-thief" || v.game === "crown-capture") {
                fresh(r);
                v.phase = "GIFT_INTRO";
                r.lineupAt = Date.now() + 2300;
              }
              else if(v.game==="animal-football") v.phase="FOOTBALL_MODE";
              else fresh(r);
              announce(r);
            }
          }
          continue;
        }
        if (v.phase === "GIFT_INTRO") {
          if (Date.now() >= (r.lineupAt ?? 0)) { v.phase = "COUNTDOWN"; announce(r); }
          if (r.world && due(2)) snapshot(r);
          continue;
        }
        if(v.phase==="FOOTBALL_LINEUP"){
          if(Date.now()>=(r.lineupAt??0)){fresh(r);announce(r);}
          continue;
        }
        if (r.world?.territory && ["PLAYING", "COUNTDOWN"].includes(v.phase)) {
          if (r.members.filter((m) => m.online).length >= 2)
            r.shortSince = undefined;
          else r.shortSince ??= Date.now();
          if (r.shortSince && Date.now() - r.shortSince >= matchGraceMs) {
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
          if (r.world && due(30)) snapshot(r);
          continue;
        }
        if (v.phase === "COUNTDOWN") {
          if (r.world && due(2)) snapshot(r);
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
                : m.online && now - m.seen < inputTimeoutMs
                  ? m.input
                  : m.online && world.zombie && m.input.brake && now - m.seen < reviveInputTimeoutMs
                    ? { ...neutral(), brake: true }
                    : world.football ? { ...neutral(), cancelShot: true } : neutral(),
            ]),
          );
          const priorPark = world.park;
          tick(r.world, games[v.game], inputs);
          if (priorPark && world.park !== priorPark) resetControls(r);
          const park = r.world.park;
          if (park?.transition?.kind === "clear") {
            const all = (v.parkBest ??= {});
            const chapter = (all[park.world] ??= {});
            const record = park.best[park.index];
            if (record < (chapter[park.index] ?? Infinity)) {
              chapter[park.index] = record;
              announce(r);
            }
          }
          for (const m of r.members) {
            m.input.action = false;
            m.input.quickShot = false;
            m.input.footballSkill = false;
            m.input.giftItem = false;
            m.input.kitchenDash = false;
            m.input.kitchenThrow = false;
            m.input.cancelShot = false;
          }
          const zombie = world.zombie;
          if (due(zombie ? 3 : 2) || world.done) snapshot(r);
          if (due(zombie ? 4 : 2) || world.done) {
            const current = r.world.territory ? ranks(r.world) : undefined;
            for (const p of r.world.players) {
              const m = r.members.find((m) => m.id === p.id);
              if (m?.online && !m.bot)
                io.to(m.socket).volatile.emit("hud", {
                  roundKey: r.world.roundKey,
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
                  ...(r.world.capture ? { capture: captureHud(r.world, p.id) } : {}),
                  ...(r.world.park ? { park: parkHud(r.world, p.id) } : {}),
                  ...(r.world.forklift ? { forklift: forkliftHud(r.world, p.id) } : {}),
                  ...(r.world.symbol ? { symbol: symbolHud(r.world, p.id) } : {}),
                  ...(r.world.gift ? { gift: giftHud(r.world, p.id) } : {}),
                  ...(r.world.kitchen ? { kitchen: kitchenHud(r.world, p.id) } : {}),
                  ...(r.world.football ? {football:footballHud(r.world,p.id)} : {}),
                  ...(r.world.zombie ? {
                    zombie: {
                      state: r.world.zombie.party[p.id], stage: r.world.zombie.stage,
                      wave: r.world.zombie.wave, map: r.world.zombie.map, vote: r.world.zombie.votes[p.id],
                      remaining: Math.max(0, Math.ceil(r.world.zombie.until - r.world.t)),
                      nearby: r.world.players.some(ally => !ally.alive && r.world!.zombie!.party[ally.id].down > r.world!.t && Math.hypot(ally.x-p.x, ally.y-p.y) < 75),
                    },
                  } : {}),
                  ...(r.world.kart ? {
                    kart: {
                      ...r.world.kart.cars[p.id],
                      finalLap: (r.world.kart.cars[p.id]?.lap ?? 0) >= kartLaps,
                      missedCheckpoint: r.world.t - (r.world.kart.cars[p.id]?.missedLapAt ?? -Infinity) < 3,
                      turboActive: (r.world.kart.cars[p.id]?.turbo ?? 0) > r.world.t,
                      trackAlert: r.world.kart.trackAlert &&
                        r.world.t - r.world.kart.trackAlert.at < 3.6
                        ? r.world.kart.trackAlert.label
                        : undefined,
                    },
                  } : {}),
                  ...(r.world.tag ? {
                    carrying: r.world.holder === p.id,
                    remaining: r.world.holder < 0 ? 0 : Math.max(0, Math.ceil(r.world.tag.expires - r.world.t)),
                  } : {}),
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
            } else if (r.world.tag) {
              v.phase = "TIME_UP";
              r.endAt = Date.now() + 1250;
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
    roomUrl: (code: string) => rooms.get(code)?.view.url,
    hasRooms: () => rooms.size > 0,
    advance,
  };
}
