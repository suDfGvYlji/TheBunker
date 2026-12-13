import http, { type IncomingHttpHeaders } from "node:http";
import {
  commandSchema,
  createRoomSchema,
  joinSchema,
  previewSchema,
  roomCodeSchema,
  sessionSchema,
  type ClientToServerEvents,
  type Player,
  type Reply,
  type Room,
  type ServerToClientEvents,
} from "@bunker/shared";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import type { Logger } from "pino";
import { Server, type Socket } from "socket.io";
import type { GameServerConfig } from "./config";
import type { Content } from "./content";
import { applyCommand, playerView, RuleError } from "./game";
import { RoomError, Rooms } from "./rooms";

type SocketData = { session?: { code: string; playerId: string }; previewPlayerId?: string };
type GameSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

class RateWindow {
  private readonly entries = new Map<string, { until: number; count: number }>();

  constructor(private readonly windowMs: number, private readonly limit: number) {}

  allow(key: string, now: number) {
    const entry = this.entries.get(key);
    if (!entry || entry.until <= now) {
      this.entries.set(key, { until: now + this.windowMs, count: 1 });
      return true;
    }
    entry.count++;
    return entry.count <= this.limit;
  }

  prune(now: number) {
    for (const [key, entry] of this.entries) {
      if (entry.until <= now) this.entries.delete(key);
    }
  }

  delete(key: string) {
    this.entries.delete(key);
  }
}

const busy = { ok: false, error: "Слишком много запросов. Попробуйте чуть позже." } as const;

function canPreview(room: Room, player: Player) {
  return room.settings.debugMode && room.hostId === player.id;
}

function previewTarget(room: Room, player: Player, playerId: string | undefined) {
  if (!playerId || !canPreview(room, player)) return undefined;
  const target = room.players.get(playerId);
  return target && (target.isBot || (target.id === player.id && target.participates)) ? target : undefined;
}

export function createGameServer(config: GameServerConfig, content: Content, logger: Logger, rooms = new Rooms()) {
  const origins = new Set(config.ALLOWED_ORIGINS);
  const allowOrigin = (headers: IncomingHttpHeaders) => {
    if (!headers.origin || origins.has(headers.origin)) return true;
    // Next.js rewrites set this header to the Host requested by the browser.
    const forwardedHost = headers["x-forwarded-host"];
    if (typeof forwardedHost !== "string") return false;
    const fetchSite = headers["sec-fetch-site"];
    if (fetchSite !== undefined && fetchSite !== "same-origin") return false;
    const protocol = headers["x-forwarded-proto"];
    return (protocol !== "https" && headers.origin === `http://${forwardedHost}`)
      || (protocol !== "http" && headers.origin === `https://${forwardedHost}`);
  };
  const app = express();
  const server = http.createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>(server, {
    cors: { origin: config.ALLOWED_ORIGINS, methods: ["GET", "POST"] },
    allowRequest: (request, callback) => callback(null, allowOrigin(request.headers)),
    maxHttpBufferSize: 8 * 1024,
  });

  const creationLimit = new RateWindow(60_000, 30);
  const authenticationLimit = new RateWindow(60_000, 180);
  const eventLimit = new RateWindow(5_000, 35);

  app.disable("x-powered-by");
  app.use((req, res, next) => {
    if (!allowOrigin(req.headers)) {
      res.status(403).json({ ok: false, error: "Этот адрес сайта не разрешён." });
      return;
    }
    next();
  });
  app.use(cors({ origin: config.ALLOWED_ORIGINS, methods: ["GET", "POST", "OPTIONS"] }));
  app.get("/health", (_req, res) => res.json({ ok: true }));
  app.get("/rooms/:code", (req, res) => {
    res.set("Cache-Control", "no-store");
    const code = roomCodeSchema.safeParse(req.params.code);
    if (!code.success) {
      res.status(400).end();
      return;
    }
    res.status(rooms.exists(code.data) ? 204 : 404).end();
  });
  app.post("/rooms", (req, res, next) => {
    res.set("Cache-Control", "no-store");
    if (!creationLimit.allow(req.ip ?? req.socket.remoteAddress ?? "", Date.now())) {
      res.status(429).json(busy);
      return;
    }
    next();
  }, express.json({ limit: "8kb" }), (req, res) => {
    const input = createRoomSchema.safeParse(req.body);
    if (!input.success) {
      res.status(400).json({ ok: false, error: "Проверьте ник и настройки комнаты." });
      return;
    }
    try {
      res.status(201).json({ ok: true, data: rooms.create(input.data, Date.now()) });
    } catch (error) {
      const known = error instanceof RoomError;
      if (!known) logger.error({ err: error }, "Не удалось создать комнату");
      res.status(known ? 503 : 500).json({
        ok: false,
        error: known ? error.message : "Не удалось создать комнату.",
      });
    }
  });

  const handleHttpError: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }
    if (error.status === 413) {
      res.status(413).json({ ok: false, error: "Запрос слишком большой." });
    } else if (error.status === 400 || error.status === 415) {
      res.status(error.status).json({ ok: false, error: "Ожидаются настройки комнаты в формате JSON." });
    } else {
      logger.error({ errorType: error.name }, "Ошибка HTTP");
      res.status(500).json({ ok: false, error: "Ошибка сервера." });
    }
  };
  app.use(handleHttpError);

  function publishPlayer(socket: GameSocket, room: Room, player: Player, now = Date.now()) {
    const target = previewTarget(room, player, socket.data.previewPlayerId);
    if (!target) delete socket.data.previewPlayerId;
    socket.emit("view", playerView(room, target ?? player, config.HOST_GRACE_MS,
      target ? (target.id === player.id ? "self" : "bot") : undefined, now));
  }

  function publish(room: Room) {
    const now = Date.now();
    for (const player of room.players.values()) {
      if (!player.socketId) continue;
      const socket = io.sockets.sockets.get(player.socketId);
      if (socket) publishPlayer(socket, room, player, now);
    }
  }

  function active(socket: GameSocket) {
    const session = socket.data.session;
    return session && rooms.current(session.code, session.playerId, socket.id);
  }

  function attach(socket: GameSocket, room: Room, player: Player, now: number) {
    const current = active(socket);
    if (current && current.player.id !== player.id) {
      rooms.disconnect(current.room, current.player, socket.id, now);
      publish(current.room);
    }
    const previous = rooms.connect(room, player, socket.id, now);
    socket.data.session = { code: room.code, playerId: player.id };
    if (current?.player.id !== player.id) delete socket.data.previewPlayerId;
    if (previous && previous !== socket.id) {
      const replaced = io.sockets.sockets.get(previous);
      replaced?.emit("session-replaced");
      replaced?.disconnect();
    }
  }

  function failure(error: unknown): Extract<Reply, { ok: false }> {
    if (error instanceof RoomError) return { ok: false, error: error.message, code: error.code };
    if (error instanceof RuleError) return { ok: false, error: error.message };
    logger.error({ err: error }, "Ошибка обработки игрового события");
    return { ok: false, error: "Ошибка сервера. Попробуйте ещё раз." };
  }

  io.on("connection", (socket) => {
    function allow(now: number, authenticating = false) {
      return eventLimit.allow(socket.id, now)
        && (!authenticating || authenticationLimit.allow(socket.handshake.address, now));
    }

    socket.on("join", (payload, ack) => {
      if (typeof ack !== "function") return;
      const now = Date.now();
      if (!allow(now, true)) return ack(busy);
      const input = joinSchema.safeParse(payload);
      if (!input.success) return ack({ ok: false, error: "Проверьте код комнаты и ник." });
      if (active(socket)?.room.code === input.data.code) {
        return ack({ ok: false, error: "Вы уже вошли в эту комнату." });
      }
      try {
        const { room, player } = rooms.join(input.data, now);
        attach(socket, room, player, now);
        ack({ ok: true, data: { code: room.code, token: player.token } });
        publish(room);
      } catch (error) {
        ack(failure(error));
      }
    });

    socket.on("resume", (payload, ack) => {
      if (typeof ack !== "function") return;
      const now = Date.now();
      if (!allow(now, true)) return ack(busy);
      const input = sessionSchema.safeParse(payload);
      if (!input.success) {
        return ack({ ok: false, error: "Некорректная сессия.", code: "session-expired" });
      }
      try {
        const { room, player } = rooms.resume(input.data);
        attach(socket, room, player, now);
        ack({ ok: true, data: { code: room.code, token: player.token } });
        publish(room);
      } catch (error) {
        ack(failure(error));
      }
    });

    socket.on("preview", (payload, ack) => {
      if (typeof ack !== "function") return;
      const now = Date.now();
      if (!allow(now)) return ack(busy);
      const session = active(socket);
      if (!session) return ack({ ok: false, error: "Сначала войдите в комнату.", code: "session-expired" });
      const input = previewSchema.safeParse(payload);
      if (!input.success) return ack({ ok: false, error: "Выберите игрока для просмотра." });
      const { room, player } = session;
      const { playerId } = input.data;
      if (playerId !== null && !previewTarget(room, player, playerId)) {
        return ack({ ok: false, error: "Этот вид доступен только ведущему отладочной комнаты для своего персонажа или бота." });
      }
      if (playerId === null) delete socket.data.previewPlayerId;
      else socket.data.previewPlayerId = playerId;
      rooms.touch(room, now);
      ack({ ok: true, data: undefined });
      publishPlayer(socket, room, player, now);
    });

    socket.on("command", (payload, ack) => {
      if (typeof ack !== "function") return;
      const now = Date.now();
      if (!allow(now)) return ack(busy);
      const session = active(socket);
      if (!session) return ack({ ok: false, error: "Сначала войдите в комнату.", code: "session-expired" });
      const command = commandSchema.safeParse(payload);
      if (!command.success) return ack({ ok: false, error: "Некорректное игровое действие." });
      const { room, player } = session;
      const target = previewTarget(room, player, socket.data.previewPlayerId);
      if (target && (target.id !== player.id || !["reveal", "vote", "action"].includes(command.data.type))) {
        return ack({ ok: false, error: "Вернитесь к виду ведущего, чтобы выполнить это действие." });
      }
      try {
        applyCommand(room, player, command.data, content, now, config.HOST_GRACE_MS);
        rooms.touch(room, now);
        ack({ ok: true, data: undefined });
        publish(room);
      } catch (error) {
        ack(failure(error));
      }
    });

    socket.on("disconnect", () => {
      eventLimit.delete(socket.id);
      const session = active(socket);
      if (session && rooms.disconnect(session.room, session.player, socket.id, Date.now())) {
        publish(session.room);
      }
    });
  });

  const sweepInterval = Math.min(config.ROOM_IDLE_MS, config.ROOM_EMPTY_MS, 30_000);
  const sweep = setInterval(() => {
    const now = Date.now();
    creationLimit.prune(now);
    authenticationLimit.prune(now);
    for (const room of rooms.removeExpired(now, config.ROOM_IDLE_MS, config.ROOM_EMPTY_MS)) {
      for (const player of room.players.values()) {
        if (!player.socketId) continue;
        const socket = io.sockets.sockets.get(player.socketId);
        if (!socket) continue;
        delete socket.data.session;
        delete socket.data.previewPlayerId;
        socket.emit("room-closed");
      }
      logger.debug({ room: room.code }, "Комната закрыта по таймауту");
    }
  }, sweepInterval);
  sweep.unref();

  return {
    server,
    async close() {
      clearInterval(sweep);
      await io.close();
    },
  };
}
