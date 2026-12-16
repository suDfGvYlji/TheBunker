import { createRoomSchema, sessionSchema } from "@bunker/shared";
import { describe, expect, it } from "vitest";
import { RoomError, Rooms } from "./rooms";

function createRoom() {
  const rooms = new Rooms();
  const session = rooms.create(createRoomSchema.parse({ nickname: "Дежурный" }), 100);
  return { rooms, session, ...rooms.resume(session) };
}

describe("Сессии комнат", () => {
  it("сохраняет только заполненные параметры своего бункера", () => {
    const rooms = new Rooms();
    const customBunker = { title: "  Подземный архив  ", duration: " 1 год и 6 месяцев ", supplies: " Вода\r\nСухпайки ", feature: " " };
    const input = createRoomSchema.parse({ nickname: "Дежурный", customBunker });
    const session = rooms.create(input, 100);
    expect(rooms.resume(session).room.customBunker).toEqual({
      title: "Подземный архив",
      duration: "1 год и 6 месяцев",
      supplies: "Вода\nСухпайки",
    });
  });

  it("восстанавливает того же игрока по токену и снимает таймер передачи роли", () => {
    const { rooms, session, room, player } = createRoom();
    expect(sessionSchema.safeParse(session).success).toBe(true);
    rooms.connect(room, player, "first", 110);
    player.cards.push({ kind: "profession", value: "Пекарь", revealed: false });

    expect(rooms.disconnect(room, player, "first", 120)).toBe(true);
    expect(room.hostAbsentSince).toBe(120);
    const resumed = rooms.resume(session);
    rooms.connect(resumed.room, resumed.player, "second", 130);

    expect(resumed.player.id).toBe(player.id);
    expect(resumed.player.cards[0].value).toBe("Пекарь");
    expect(room.hostAbsentSince).toBeUndefined();
    expect(rooms.current(room.code, player.id, "second")?.player).toBe(player);
    expect(() => rooms.resume({ ...session, token: "0".repeat(64) })).toThrow(RoomError);
  });

  it("отзывает старое подключение без сброса нового", () => {
    const { rooms, room, player } = createRoom();
    expect(rooms.connect(room, player, "old", 110)).toBeUndefined();
    expect(rooms.connect(room, player, "new", 120)).toBe("old");
    expect(rooms.disconnect(room, player, "old", 130)).toBe(false);
    expect(rooms.current(room.code, player.id, "old")).toBeUndefined();
    expect(rooms.current(room.code, player.id, "new")?.player).toBe(player);
    expect(room.hostAbsentSince).toBeUndefined();
  });

  it("сверяет ники без учёта регистра", () => {
    const { rooms, room } = createRoom();
    expect(() => rooms.join({ code: room.code, nickname: "ДЕЖУРНЫЙ" }, 120)).toThrow("ник уже занят");
    const { player } = rooms.join({ code: room.code, nickname: "Связист" }, 130);
    expect(player.id).not.toBe(room.hostId);
  });

  it("удаляет пустые и бездействующие комнаты по разным таймаутам", () => {
    const { rooms, room, player } = createRoom();
    const empty = rooms.create(createRoomSchema.parse({ nickname: "Проводник" }), 100);
    rooms.connect(room, player, "connected", 110);

    expect(rooms.removeExpired(130, 100, 30).map(({ code }) => code)).toEqual([empty.code]);
    expect(rooms.removeExpired(209, 100, 30)).toEqual([]);
    expect(rooms.removeExpired(210, 100, 30)).toEqual([room]);
    expect(rooms.store.get(room.code)).toBeUndefined();
  });
});
