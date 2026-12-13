import { randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import type { createRoomSchema, joinSchema, Player, Reply, Room, Session } from "@bunker/shared";
import type { z } from "zod";

type CreateRoom = z.output<typeof createRoomSchema>;
type Join = z.output<typeof joinSchema>;

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export interface RoomStore {
  get(code: string): Room | undefined;
  save(room: Room): void;
  delete(code: string): void;
  rooms(): Iterable<Room>;
}

export class MemoryRoomStore implements RoomStore {
  private readonly entries = new Map<string, Room>();

  get(code: string) {
    return this.entries.get(code);
  }

  save(room: Room) {
    this.entries.set(room.code, room);
  }

  delete(code: string) {
    this.entries.delete(code);
  }

  rooms() {
    return this.entries.values();
  }
}

export class RoomError extends Error {
  constructor(message: string, readonly code?: Extract<Reply, { ok: false }>["code"]) {
    super(message);
  }
}

export function createPlayer(nickname: string, participates: boolean, now: number): Player {
  return {
    id: randomUUID(),
    nickname,
    token: randomBytes(32).toString("hex"),
    participates,
    cards: [],
    alive: false,
    disconnectedAt: now,
  };
}

export function getNicknameKey(nickname: string) {
  return nickname.normalize("NFKC").toLowerCase();
}

export function logEvent(room: Room, category: string, message: string) {
  const events = room.events;
  const id = (events.at(-1)?.id ?? 0) + 1;
  events.push({ id, round: room.game?.round, category, message });
  // Each room update sends the history to every connected player.
  if (events.length > 200) events.shift();
}

export class Rooms {
  constructor(readonly store: RoomStore = new MemoryRoomStore()) {}

  exists(code: string) {
    return this.store.get(code) !== undefined;
  }

  create(input: CreateRoom, now: number): Session {
    const { nickname, customScenario, customBunker, ...settings } = input;
    const host = createPlayer(nickname, settings.hostPlays, now);
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = Array.from({ length: 5 }, () => codeAlphabet[randomInt(codeAlphabet.length)]).join("");
      if (this.store.get(code)) continue;
      this.store.save({
        events: [{ id: 1, category: "Лобби", message: `Комната создана. Ведущий — ${nickname}.` }],
        code,
        hostId: host.id,
        players: new Map([[host.id, host]]),
        hostAbsentSince: now,
        settings,
        customScenario: customScenario || undefined,
        customBunker: customBunker && Object.keys(customBunker).length > 0 ? customBunker : undefined,
        lastActivity: now,
      });
      return { code, token: host.token };
    }
    throw new RoomError("Не удалось подобрать код комнаты. Попробуйте ещё раз.");
  }

  join({ code, nickname }: Join, now: number) {
    const room = this.store.get(code);
    if (!room) throw new RoomError("Комната с таким кодом не найдена.", "room-not-found");
    if (room.game && room.game.phase !== "finished") {
      throw new RoomError("Партия уже идёт. Войти можно после её завершения.");
    }
    const nicknameKey = getNicknameKey(nickname);
    const players = [...room.players.values()];
    if (players.some((player) => getNicknameKey(player.nickname) === nicknameKey)) {
      throw new RoomError("Этот ник уже занят.");
    }
    if (players.filter((player) => player.participates).length >= room.settings.maxPlayers) {
      throw new RoomError("В комнате больше нет свободных мест.");
    }
    const player = createPlayer(nickname, true, now);
    room.players.set(player.id, player);
    return { room, player };
  }

  resume({ code, token }: Session) {
    const room = this.store.get(code);
    if (!room) throw new RoomError("Комната с таким кодом не найдена.", "room-not-found");
    const supplied = Buffer.from(token, "hex");
    const player = [...room.players.values()].find((candidate) => {
      const expected = Buffer.from(candidate.token, "hex");
      return !candidate.isBot && supplied.length === expected.length && timingSafeEqual(supplied, expected);
    });
    if (!player) {
      throw new RoomError("Сессия истекла. Войдите в комнату заново.", "session-expired");
    }
    return { room, player };
  }

  connect(room: Room, player: Player, socketId: string, now: number) {
    const previous = player.socketId;
    if (previous !== socketId) {
      logEvent(room, "Вход", `${player.nickname} подключается к комнате.`);
    }
    player.socketId = socketId;
    delete player.disconnectedAt;
    if (room.hostId === player.id) delete room.hostAbsentSince;
    this.touch(room, now);
    return previous;
  }

  disconnect(room: Room, player: Player, socketId: string, now: number) {
    if (player.socketId !== socketId) return false;
    logEvent(room, "Связь", `${player.nickname} отключился от комнаты.`);
    delete player.socketId;
    player.disconnectedAt = now;
    if (room.hostId === player.id) room.hostAbsentSince = now;
    this.touch(room, now);
    return true;
  }

  current(code: string, playerId: string, socketId: string) {
    const room = this.store.get(code);
    const player = room?.players.get(playerId);
    return room && player?.socketId === socketId ? { room, player } : undefined;
  }

  touch(room: Room, now: number) {
    room.lastActivity = now;
    this.store.save(room);
  }

  removeExpired(now: number, idleMs: number, emptyMs: number) {
    const expired: Room[] = [];
    for (const room of this.store.rooms()) {
      const empty = ![...room.players.values()].some((player) => player.socketId);
      if (now - room.lastActivity >= Math.min(idleMs, empty ? emptyMs : idleMs)) {
        this.store.delete(room.code);
        expired.push(room);
      }
    }
    return expired;
  }
}
