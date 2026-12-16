import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { cardKinds, commandSchema, createRoomSchema, customBunkerSchema, maxRevealedPerPlayer, type ActionId, type Command, type Player, type Room } from "@bunker/shared";
import { loadContent } from "./content";
import { applyCommand, playerView } from "./game";
import { revealedTotal } from "./rules";

const content = loadContent();

function setup(seats = 2, hostPlays = true, { debugMode = false, participants = 4, bots = 0 } = {}, revealsPerRound?: number) {
  const { nickname, ...settings } = createRoomSchema.parse({ nickname: "Ведущий", bunkerSeats: seats, hostPlays, debugMode, revealsPerRound });
  const players: Player[] = Array.from({ length: participants + (hostPlays ? 0 : 1) }, (_, index) => ({
    id: randomUUID(),
    nickname: index === 0 ? nickname : `Игрок ${index}`,
    socketId: `socket-${index}`,
    token: `token-${index}`,
    participates: index > 0 || hostPlays,
    alive: false,
    cards: [],
  }));
  const [host] = players;
  const room: Room = {
    events: [], code: "ABCDE", settings, hostId: host.id,
    players: new Map(players.map((player) => [player.id, player])),
    lastActivity: 0,
  };
  const act = (player: Player, command: Command, now = 0) => applyCommand(room, player, command, content, now, 60_000);
  for (let index = 0; index < bots; index++) act(host, { type: "add-bot" });
  act(host, { type: "start" });
  const game = room.game!;
  const open = () => act(host, { type: "open-voting", round: game.round, ballotId: game.ballotId });
  const vote = (player: Player, target: Player) => act(player, { type: "vote", targetId: target.id, ballotId: game.ballotId });
  const close = () => act(host, { type: "close-voting", ballotId: game.ballotId });
  const use = (player: Player, id: ActionId, extras?: Partial<Pick<Extract<Command, { type: "action" }>, "kind" | "targetId">>) => {
    player.action = content.actions.find((card) => card.id === id);
    act(player, { type: "action", actionId: id, round: game.round, ballotId: game.ballotId, ...extras });
  };
  return { room, game, players, host, act, open, vote, close, use };
}

describe("Лимит раскрытий", () => {
  it("рассчитывает общий лимит за раунд и пересчитывает его после исключения", () => {
    const { room, game, players, host, act, open, vote, close } = setup(4, true, { participants: 11 });
    const hiddenTotal = () => [...room.players.values()].filter((player) => player.alive)
      .reduce((total, player) => total + player.cards.filter((card) => !card.revealed).length, 0);
    function eliminate(index: number) {
      open();
      vote(host, players[index]);
      close();
      if (game.phase !== "finished") act(host, { type: "next-round", round: game.round });
    }

    expect(game.revealTarget).toBe(Math.ceil((99 - 11) / 7));
    expect(Object.values(game.revealLimits).every((limit) => limit === Math.ceil(game.revealTarget / 11))).toBe(true);
    act(host, { type: "reveal", kind: "profession", round: 1 });
    eliminate(10);
    // 10 игроков, 4 места: по одной закрытой карте каждого игрока остаётся тайной.
    for (const eliminated of [9, 8, 7, 6, 5, 4]) {
      const livingPlayers = [...room.players.values()].filter((player) => player.alive);
      const revealable = hiddenTotal() - livingPlayers.length;
      const expectedTarget = Math.ceil(revealable / (livingPlayers.length - game.seats));
      expect(game.revealTarget).toBe(expectedTarget);
      expect(game.revealLimits).toEqual(Object.fromEntries(
        livingPlayers.map((player) => [player.id, Math.ceil(expectedTarget / livingPlayers.length)]),
      ));
      expect(game.revealedThisRound).toEqual({});
      let opened = 0;
      for (const player of livingPlayers) {
        let revealed = player.cards.filter((card) => card.revealed).length;
        let personal = game.revealedThisRound[player.id] ?? 0;
        const personalLimit = game.revealLimits[player.id] ?? 0;
        for (const card of player.cards.filter((card) => !card.revealed)) {
          if (opened >= game.revealTarget || revealed >= maxRevealedPerPlayer || personal >= personalLimit) break;
          act(player, { type: "reveal", kind: card.kind, round: game.round });
          opened++;
          revealed++;
          personal++;
        }
        if (opened >= game.revealTarget) break;
      }
      expect(opened).toBe(game.revealTarget);
      expect(Object.values(game.revealedThisRound).reduce((sum, count) => sum + count, 0)).toBe(opened);
      eliminate(eliminated);
    }
    expect(game.phase).toBe("finished");
    expect(players.every((player) => player.cards.every((card) => card.revealed))).toBe(true);
  });

  it("не позволяет раскрыть карты сверх общего лимита раунда", () => {
    const { game, players: [host, other, third, target], act, open, vote, close } = setup(2, true, {}, 3);
    expect(game.revealTarget).toBe(3);
    expect(game.revealLimits).toEqual({ [host.id]: 1, [other.id]: 1, [third.id]: 1, [target.id]: 1 });
    for (const player of [host, other, third]) act(player, { type: "reveal", kind: "profession", round: 1 });
    expect(game.revealedThisRound).toEqual({ [host.id]: 1, [other.id]: 1, [third.id]: 1 });
    expect(() => act(host, { type: "reveal", kind: "bio", round: 1 })).toThrow("Лимит раскрытий");
    expect(() => act(target, { type: "reveal", kind: "profession", round: 1 })).toThrow("Лимит раскрытий");

    for (const player of [host, other, third, target]) {
      for (const card of player.cards) card.revealed = true;
    }
    host.cards[0].revealed = false;
    host.cards[1].revealed = false;
    other.cards[0].revealed = false;
    third.cards[0].revealed = false;
    open();
    vote(host, target);
    close();
    act(host, { type: "next-round", round: 1 });
    expect(game.revealTarget).toBe(1);
  });

  it("не позволяет раскрыть девятую характеристику персонажа", () => {
    const { game, host, act } = setup(1, true, { debugMode: true, participants: 1 });
    expect(game.revealTarget).toBe(maxRevealedPerPlayer);
    expect(revealedTotal(game)).toBe(0);
    for (const card of host.cards.slice(0, maxRevealedPerPlayer)) {
      act(host, { type: "reveal", kind: card.kind, round: game.round });
    }
    expect(host.cards.filter((card) => card.revealed)).toHaveLength(maxRevealedPerPlayer);
    expect(() => act(host, { type: "reveal", kind: host.cards[maxRevealedPerPlayer].kind, round: game.round }))
      .toThrow("максимальное число");
  });

  it("не позволяет принудительно раскрыть карту сверх лимита раунда", () => {
    const { game, players: [host, other, third], act, use } = setup(2, true, {}, 1);
    use(host, "force-reveal", { targetId: other.id });
    expect(game.revealedThisRound).toEqual({ [other.id]: 1 });
    expect(revealedTotal(game)).toBe(1);
    other.action = content.actions.find((card) => card.id === "force-reveal");
    expect(() => act(other, {
      type: "action", actionId: "force-reveal", targetId: third.id, round: game.round, ballotId: game.ballotId,
    })).toThrow("Лимит раскрытий");
    expect(third.cards.every((card) => !card.revealed)).toBe(true);
  });
});

describe("Общий журнал", () => {
  it("показывает раскрытия и итоги, сохраняя тайну голосования", () => {
    const { room, players: [a, b, c], act, open, vote, close } = setup(3);
    act(a, { type: "reveal", round: 1, kind: "profession" });
    expect(room.events.at(-1)?.message).toContain(a.cards[0].value);
    open();
    const before = room.events.length;
    expect(() => vote(a, a)).toThrow();
    expect(room.events).toHaveLength(before);
    vote(a, b);
    vote(a, c);
    const votes = playerView(room, b, 0).events.slice(before);
    expect(votes.map((entry) => entry.message)).toEqual(["Получен тайный голос.", "Один из участников изменил голос."]);
    close();
    expect(room.events.slice(-3).map((entry) => entry.category)).toEqual(["Подсчёт", "Итог", "Финал"]);
  });

  it("отражает действия бота и ограничивает историю комнаты", () => {
    const { room, players: [a, b, c], open, vote } = setup(2, true, { debugMode: true, bots: 1 });
    expect(room.events.some((event) => event.category === "Раскрытие" && event.message.includes("Бот 1"))).toBe(true);
    open();
    for (let index = 0; index < 205; index++) vote(a, index % 2 ? b : c);
    expect(room.events).toHaveLength(200);
    expect(room.events.at(-1)!.id).toBeGreaterThan(200);
  });
});

describe("Общий таймер", () => {
  it("разрешает ведущему запустить и остановить единый таймер", () => {
    const { room, game, players: [host, guest], act } = setup();
    const startedAt = 1_700_000_000_000;
    act(host, { type: "start-timer", seconds: 90, round: game.round }, startedAt);

    expect(game.timerEndsAt).toBe(startedAt + 90_000);
    expect(playerView(room, host, 0, undefined, startedAt + 250).game?.timer).toEqual({
      endsAt: startedAt + 90_000,
      serverNow: startedAt + 250,
    });
    expect(playerView(room, guest, 0, undefined, startedAt + 250).game?.timer).toEqual({
      endsAt: startedAt + 90_000,
      serverNow: startedAt + 250,
    });
    expect(room.events.at(-1)).toMatchObject({ category: "Таймер", message: "Ведущий запустил таймер на 90 сек." });
    expect(() => act(guest, { type: "start-timer", seconds: 30, round: game.round }, startedAt + 1_000))
      .toThrow("только ведущему");
    expect(() => act(host, { type: "start-timer", seconds: 30, round: game.round }, startedAt + 1_000))
      .toThrow("уже запущен");
    expect(() => act(guest, { type: "stop-timer", round: game.round }, startedAt + 1_000))
      .toThrow("только ведущему");

    act(host, { type: "stop-timer", round: game.round }, startedAt + 1_000);
    expect(game.timerEndsAt).toBeUndefined();
    expect(playerView(room, guest, 0, undefined, startedAt + 1_000).game?.timer).toBeUndefined();
    expect(room.events.at(-1)).toMatchObject({ category: "Таймер", message: "Ведущий остановил таймер." });
  });

  it("сохраняет истёкшее время для клиентов и позволяет ведущему перезапустить таймер", () => {
    const { room, game, host, act } = setup();
    act(host, { type: "start-timer", seconds: 10, round: game.round }, 1_000);
    expect(playerView(room, host, 0, undefined, 12_000).game?.timer).toEqual({ endsAt: 11_000, serverNow: 12_000 });

    act(host, { type: "start-timer", seconds: 20, round: game.round }, 12_000);
    expect(game.timerEndsAt).toBe(32_000);
  });

  it("ставит таймер на паузу, добавляет время и возобновляет", () => {
    const { room, game, host, act } = setup();
    act(host, { type: "start-timer", seconds: 60, round: game.round }, 1_000);
    act(host, { type: "pause-timer", round: game.round }, 11_000);
    expect(game.timerEndsAt).toBeUndefined();
    expect(game.timerRemainingMs).toBe(50_000);
    expect(playerView(room, host, 0, undefined, 20_000).game?.timer).toEqual({ paused: true, remainingMs: 50_000 });

    act(host, { type: "add-timer", seconds: 30, round: game.round }, 20_000);
    expect(game.timerRemainingMs).toBe(80_000);

    act(host, { type: "pause-timer", round: game.round }, 20_000);
    expect(game.timerRemainingMs).toBeUndefined();
    expect(game.timerEndsAt).toBe(100_000);

    act(host, { type: "add-timer", seconds: 300, round: game.round }, 20_000);
    expect(game.timerEndsAt).toBe(400_000);

    expect(() => act(host, { type: "add-timer", seconds: 60, round: game.round }, 1_000_000)).toThrow("уже остановлен");
    expect(() => act(host, { type: "pause-timer", round: game.round }, 1_000_000)).toThrow("уже остановлен");

    act(host, { type: "stop-timer", round: game.round }, 1_000_000);
    expect(game.timerEndsAt).toBeUndefined();
    expect(game.timerRemainingMs).toBeUndefined();
  });

  it("проверяет длительность и сбрасывает таймер при завершении партии", () => {
    expect(() => commandSchema.parse({ type: "start-timer", seconds: 0, round: 1 })).toThrow();
    expect(() => commandSchema.parse({ type: "start-timer", seconds: 1.5, round: 1 })).toThrow();
    expect(() => commandSchema.parse({ type: "start-timer", seconds: 3601, round: 1 })).toThrow();

    const { room, game, host, act } = setup(2, true, { debugMode: true, participants: 1 });
    act(host, { type: "start-timer", seconds: 60, round: game.round });
    act(host, { type: "finish-solo", ballotId: game.ballotId });
    expect(game.timerEndsAt).toBeUndefined();
    expect(playerView(room, host, 0).game?.timer).toBeUndefined();
    expect(() => act(host, { type: "start-timer", seconds: 60, round: game.round }))
      .toThrow("только во время игры");
    act(host, { type: "start" });
    expect(room.game?.timerEndsAt).toBeUndefined();
  });
});

describe("Свой бункер", () => {
  it("нормализует пустые и многострочные поля и проверяет ограничения", () => {
    expect(customBunkerSchema.parse({ title: "  ", supplies: " Вода\r\nЕда ", feature: "", area: 75 }))
      .toEqual({ supplies: "Вода\nЕда", area: 75 });
    expect(() => customBunkerSchema.parse({ area: 0 })).toThrow();
    expect(() => customBunkerSchema.parse({ title: "а".repeat(121) })).toThrow();
    expect(() => customBunkerSchema.parse({ feature: "а".repeat(401) })).toThrow();
  });

  it("разрешает настройку только ведущему между партиями и дополняет её одним шаблоном", () => {
    const { room, game, players: [host, guest], act } = setup();
    game.phase = "finished";
    const customBunker = { area: 777, feature: "Скрытая лаборатория" };

    expect(() => act(guest, { type: "set-custom-bunker", customBunker })).toThrow("только ведущему");
    act(host, { type: "set-custom-bunker", customBunker });
    expect(playerView(room, host, 0).customBunker).toEqual(customBunker);
    expect(playerView(room, guest, 0)).not.toHaveProperty("customBunker");
    expect(playerView(room, host, 0, "self")).not.toHaveProperty("customBunker");

    act(host, { type: "start" });
    expect(room.game?.bunker).toMatchObject(customBunker);
    expect(content.bunkers).toContainEqual(expect.objectContaining({
      title: room.game?.bunker.title,
      supplies: room.game?.bunker.supplies,
    }));
    expect(playerView(room, host, 0)).not.toHaveProperty("customBunker");
  });

  it("очищает ручную настройку и возвращает случайный шаблон", () => {
    const { room, game, host, act } = setup();
    game.phase = "finished";
    room.customBunker = { title: "Свой бункер" };
    act(host, { type: "set-custom-bunker", customBunker: {} });
    expect(room.customBunker).toBeUndefined();
    expect(room.events.at(-1)).toMatchObject({ category: "Бункер", message: "Ведущий выбрал случайный бункер." });
  });
});

describe("Режим отладки", () => {
  it("сохраняет обычный порог старта и требует хотя бы одного игрока с персонажем в режиме отладки", () => {
    expect(createRoomSchema.parse({ nickname: "Ведущий" }).debugMode).toBe(false);
    expect(() => setup(2, true, { participants: 1 })).toThrow("хотя бы 4");
    expect(() => setup(2, false, { debugMode: true, participants: 0 })).toThrow("игрок с персонажем");
  });

  it("даёт одному игроку раскрывать карты, завершить партию и сыграть снова", () => {
    const { room, game, host, act, open } = setup(2, true, { debugMode: true, participants: 1 });
    expect(game).toMatchObject({ phase: "reveal-round", seats: 1, solo: true });
    expect(host.cards.map((card) => card.kind)).toEqual(cardKinds);
    const finish = { type: "finish-solo", ballotId: game.ballotId } as const;
    act(host, { type: "reveal", kind: "profession", round: game.round });
    expect(host.cards.find(({ kind }) => kind === "profession")?.revealed).toBe(true);
    expect(() => open()).toThrow("нельзя начать голосование");
    act(host, finish);
    expect(playerView(room, host, 0).phase).toBe("finished");
    expect(host.alive).toBe(true);
    expect(host.cards.every((card) => card.revealed)).toBe(true);
    expect(game.eliminated).toEqual([]);
    act(host, { type: "start" });
    expect(room.game?.phase).toBe("reveal-round");
    expect(() => act(host, finish)).toThrow("текущую одиночную отладочную партию");
  });

  it("даёт ведущему без персонажа завершить партию для одного гостя", () => {
    const { game, players: [host, guest], act } = setup(2, false, { debugMode: true, participants: 1 });
    const finish = { type: "finish-solo", ballotId: game.ballotId } as const;
    expect(() => act(guest, finish)).toThrow("только ведущему");
    act(host, finish);
    expect(host.alive).toBe(false);
    expect(guest.alive).toBe(true);
    expect(game.phase).toBe("finished");
  });

  it("использует обычное голосование при двух игроках", () => {
    const { game, host, act, open } = setup(1, true, { debugMode: true, participants: 2 });
    expect(game.solo).toBe(false);
    expect(() => act(host, { type: "finish-solo", ballotId: game.ballotId })).toThrow("одиночную");
    open();
    expect(game.phase).toBe("voting");
  });

  it("оставляет один голос для подсчёта, когда у финальной пары есть бот", () => {
    const human = setup(1, true, { debugMode: true, participants: 1, bots: 1 });
    const bot = [...human.room.players.values()].find((player) => player.isBot)!;
    expect(bot.cards.filter((card) => card.revealed)).toHaveLength(maxRevealedPerPlayer);
    human.open();
    expect(human.game.votes).toEqual({});
    human.vote(human.host, bot);
    human.close();
    expect(human.game.eliminated).toEqual([bot.id]);
    expect(human.game.phase).toBe("finished");

    const automated = setup(1, false, { debugMode: true, participants: 0, bots: 2 });
    automated.open();
    expect(automated.game.phase).toBe("voting");
    expect(Object.keys(automated.game.votes)).toHaveLength(1);
    automated.close();
    expect(automated.game.phase).toBe("finished");
  });
});

describe("Голосование", () => {
  it("считает изменённый голос один раз и завершает голосование после последнего голоса", () => {
    const { game, players: [a, b, c, d], open, vote } = setup();
    open();
    expect(() => vote(a, a)).toThrow("Нельзя голосовать за себя");
    vote(a, c);
    vote(a, b);
    vote(b, a);
    vote(c, b);
    vote(d, b);
    expect(game.phase).toBe("elimination");
    expect(game.eliminated).toEqual([b.id]);
    expect(b.cards.every((card) => !card.revealed)).toBe(true);
  });

  it("ограничивает переголосование кандидатами с равным результатом и отклоняет старые голоса", () => {
    const { game, players: [a, b, c, d], act, open, vote, close } = setup();
    open();
    const oldBallot = game.ballotId;
    vote(a, c);
    vote(b, d);
    close();
    expect(game.phase).toBe("revote");
    expect(game.candidates).toEqual([c.id, d.id]);
    expect(() => vote(a, b)).toThrow("нельзя голосовать");
    expect(() => act(a, { type: "vote", targetId: c.id, ballotId: oldBallot })).toThrow("недоступно");
    vote(a, d);
    vote(b, d);
    vote(c, d);
    vote(d, c);
    expect(game.eliminated).toEqual([d.id]);
  });

  it("завершает игру ровно при заполнении бункера и сохраняет порядок исключения", () => {
    const { room, game, players: [a, b, c, d], act, open, vote, close } = setup();
    open();
    vote(a, b);
    close();
    act(a, { type: "next-round", round: game.round });
    open();
    vote(a, d);
    close();
    expect(game.phase).toBe("finished");
    const view = playerView(room, b, 0);
    expect(view.game?.eliminated).toEqual([b.id, d.id]);
    expect(view.players.filter((player) => player.alive).map((player) => player.id)).toEqual([a.id, c.id]);
    for (const player of view.players) {
      expect(player.cards).toHaveLength(cardKinds.length);
      expect(player.cards.every((card) => card.revealed && card.value)).toBe(true);
    }
    act(a, { type: "start" });
    expect(room.game?.eliminated).toEqual([]);
  });

  it("сохраняет роль ведущего без персонажа и показывает ему прогресс раскрытия", () => {
    const { room, game, players: [host, player], act, open } = setup(2, false);
    expect(host.cards).toEqual([]);
    expect(host.alive).toBe(false);
    act(player, { type: "reveal", kind: "profession", round: game.round });
    expect(playerView(room, host, 0).game?.revealProgress).toEqual({ revealed: 1, required: 16 });
    expect(playerView(room, host, 0).players[1].progress).toEqual({ revealed: 1, required: 4 });
    expect(playerView(room, player, 0).game?.revealProgress).toEqual({ revealed: 1, required: 16 });
    expect(playerView(room, player, 0).players[1].progress).toEqual({ revealed: 1, required: 4 });
    open();
    expect(game.candidates).not.toContain(host.id);
  });
});

describe("Карты и приватность", () => {
  it.each(["profession", "hobby"] as const)("сохраняет уровень %s при обмене и раскрытии", (kind) => {
    const { room, game, players: [a, b], act, use } = setup();
    const original = b.cards.find((card) => card.kind === kind)!.value;
    expect(original).toMatch(/ · [А-ЯЁ][а-яё]+$/u);
    use(a, "exchange", { targetId: b.id, kind });
    expect(playerView(room, a, 0).self.cards.find((card) => card.kind === kind)?.value).toBe(original);
    act(a, { type: "reveal", kind, round: game.round });
    expect(playerView(room, b, 0).players[0].cards.find((card) => card.kind === kind)?.value).toBe(original);
  });

  it.each(["inventory", "largeInventory", "humanTrait"] as const)("выдаёт, обменивает и раскрывает характеристику %s", (kind) => {
    const { room, game, players: [a, b], act } = setup();
    const first = a.cards.find((card) => card.kind === kind)!;
    const second = b.cards.find((card) => card.kind === kind)!;
    expect(content.characteristics[kind]).toContain(first.value);
    expect(content.characteristics[kind]).toContain(second.value);
    const [firstValue, secondValue] = content.characteristics[kind];
    first.value = firstValue;
    second.value = secondValue;
    expect(playerView(room, b, 0).players[0].cards.find((card) => card.kind === kind))
      .toEqual({ kind, revealed: false });

    a.action = content.actions.find((card) => card.id === "exchange");
    act(a, commandSchema.parse({
      type: "action", actionId: "exchange", targetId: b.id, kind, round: game.round, ballotId: game.ballotId,
    }));
    expect(first.value).toBe(secondValue);
    expect(second.value).toBe(firstValue);
    act(a, commandSchema.parse({ type: "reveal", kind, round: game.round }));
    expect(playerView(room, b, 0).players[0].cards.find((card) => card.kind === kind))
      .toEqual({ kind, value: secondValue, revealed: true });
  });

  it("выдаёт только свои закрытые карты и скрывает голоса и токены других игроков", () => {
    const { room, game, players: [a, b], act, open, vote } = setup();
    b.cards[0].value = "закрытая карта второго игрока";
    b.cards[1].value = "публичное значение после раскрытия";
    act(b, { type: "reveal", kind: "bio", round: game.round });
    open();
    vote(b, a);
    const view = playerView(room, a, 0);
    expect(JSON.stringify(view)).not.toContain(b.cards[0].value);
    expect(JSON.stringify(view)).not.toContain(b.token);
    expect(view.players[1].cards[0]).toEqual({ kind: "profession", revealed: false });
    expect(view.players[1].cards[1].value).toBe(b.cards[1].value);
    expect(view.self.cards).toEqual(a.cards);
    expect(view.self.vote).toBeUndefined();
    expect(view.game?.voted).toBe(1);
    expect(view).not.toHaveProperty("game.votes");
  });

  it("обменивает закрытые карты одного типа и расходует карту действия", () => {
    const { game, players: [a, b], act, use } = setup();
    a.cards[0].value = "А";
    b.cards[0].value = "Б";
    use(a, "exchange", { targetId: b.id, kind: "profession" });
    expect(a.cards[0].value).toBe("Б");
    expect(b.cards[0].value).toBe("А");
    expect(a.action).toBeUndefined();
    expect(() => act(a, { type: "action", actionId: "exchange", targetId: b.id,
      kind: "profession", round: game.round, ballotId: game.ballotId })).toThrow("недоступна");
  });

  it("делает игрока недоступным для голосования и снимает иммунитет после исключения", () => {
    const { game, players: [a, b, c], open, vote, close, use } = setup();
    open();
    vote(b, a);
    use(a, "immunity");
    expect(game.votes).toEqual({});
    expect(() => vote(b, a)).toThrow("нельзя голосовать");
    vote(b, c);
    close();
    expect(game.eliminated).toEqual([c.id]);
    expect(game.immunity).toEqual([]);
  });

  it("обнуляет отменённое голосование и оставляет решение о перезапуске ведущему", () => {
    const { game, players: [a, b, c], act, open, vote, use } = setup();
    open();
    const original = game.ballotId;
    vote(a, b);
    vote(b, a);
    act(a, { type: "close-voting", ballotId: original });
    expect(game.phase).toBe("revote");
    const candidates = [...game.candidates];
    vote(c, b);
    use(c, "cancel-vote");
    expect(game.votes).toEqual({});
    expect(game.phase).toBe("reveal-round");
    expect(() => act(c, { type: "open-voting", round: game.round, ballotId: game.ballotId })).toThrow("только ведущему");
    expect(() => act(a, { type: "open-voting", round: game.round, ballotId: original })).toThrow("нельзя начать");
    open();
    expect(game.phase).toBe("revote");
    expect(game.candidates).toEqual(candidates);
    expect(game.ballotId).toBeGreaterThan(original);
  });

  it("удваивает голос только для соответствующего голосования", () => {
    const { game, players: [a, b, c], open, vote, close, use } = setup();
    use(a, "double-vote");
    open();
    vote(a, c);
    vote(b, a);
    close();
    expect(game.eliminated).toEqual([c.id]);
    expect(game.doubleVotes).toEqual([]);
  });

  it("принудительно открывает ровно одну случайную закрытую карту", () => {
    const { room, players: [a, b, c], use } = setup();
    use(a, "force-reveal", { targetId: b.id });
    expect(playerView(room, c, 0).players[1].cards.filter((card) => !!card.value)).toHaveLength(1);
    expect(playerView(room, a, 0).game?.revealProgress.revealed).toBe(1);
  });

  it("передаёт результат подглядывания только владельцу и не публикует цель", () => {
    const { room, players: [a, b, c], use } = setup();
    use(a, "peek", { targetId: b.id });
    expect(playerView(room, a, 0).self.peeked?.playerId).toBe(b.id);
    expect(b.cards.every((card) => !card.revealed)).toBe(true);
    const other = playerView(room, c, 0);
    expect(other.self.peeked).toBeUndefined();
    expect(other.events.at(-1)?.message).toBe(`${a.nickname} · Подсмотреть`);
    expect(other.game?.actions[0]).not.toHaveProperty("targetId");
    expect(other.game?.actions[0].actionId).toBe("peek");
  });
});

describe("Дополнительные одноразовые способности", () => {
  it.each([true, false])("лечит без изменения видимости здоровья (%s)", (revealed) => {
    const { host, use, game, act } = setup();
    const card = host.cards.find((item) => item.kind === "health")!;
    card.value = "Астма · Средняя";
    card.revealed = revealed;
    use(host, "cure");
    expect(card).toEqual({ kind: "health", value: "Идеально здоров", revealed });
    expect(revealedTotal(game)).toBe(0);
    expect(() => act(host, { type: "action", actionId: "cure", round: 1, ballotId: game.ballotId }))
      .toThrow("недоступна");
  });

  it("заменяет одну закрытую карту и сохраняет уровень новой профессии", () => {
    const { host, use } = setup();
    const before = structuredClone(host.cards);
    use(host, "redraw", { kind: "profession" });
    expect(host.cards[0].value.split(" · ")[0]).not.toBe(before[0].value.split(" · ")[0]);
    expect(host.cards[0].value).toContain(" · ");
    expect(host.cards.slice(1)).toEqual(before.slice(1));
    expect(host.action).toBeUndefined();
  });

  it("копирует значение, сохраняя оригинал и тайну обеих карт", () => {
    const { room, players: [a, b, c], use } = setup();
    b.cards[0].value = "Секретная профессия";
    use(a, "copy", { targetId: b.id, kind: "profession" });
    expect(a.cards[0].value).toBe("Секретная профессия");
    expect(b.cards[0].value).toBe(a.cards[0].value);
    expect(JSON.stringify(playerView(room, c, 0))).not.toContain("Секретная профессия");
    expect(room.game?.actions.at(-1)?.targetId).toBe(b.id);
  });

  it("перемешивает только закрытые карты живых игроков без возврата своей", () => {
    const { players, use } = setup(2, true, { participants: 5 });
    players.forEach((p, index) => { p.cards[0].value = String(index); });
    players[3].cards[0].revealed = true;
    players[4].alive = false;
    use(players[0], "shuffle", { kind: "profession" });
    const values = players.map((p) => p.cards[0].value);
    expect(values.slice(0, 3).sort()).toEqual(["0", "1", "2"]);
    values.slice(0, 3).forEach((value, i) => expect(value).not.toBe(String(i)));
    expect(values.slice(3)).toEqual(["3", "4"]);
  });

  it.each(["shuffle", "copy", "redraw"] as const)("сохраняет %s при недопустимом выборе", (id) => {
    const { game, players: [a, b], use } = setup();
    a.cards[0].revealed = true;
    for (const kind of ["bio", "profession"] as const) {
      expect(() => use(a, id, { kind, targetId: b.id })).toThrow("характеристик");
      expect(a.action?.id).toBe(id);
      expect(game.actions).toHaveLength(0);
    }
  });

  it("блокирует только неиспользованное действие другого игрока", () => {
    const { players: [a, b, c], use, game } = setup();
    use(a, "disarm", { targetId: b.id });
    expect(a.action).toBeUndefined();
    expect(b.action).toBeUndefined();
    expect(() => use(c, "disarm", { targetId: b.id })).toThrow("нет карты");
    expect(c.action?.id).toBe("disarm");
    expect(game.actions).toHaveLength(1);
  });

  it("защищает союзника до исключения и сохраняет остальные голоса", () => {
    const { game, players: [a, b, c], open, vote, close, use } = setup();
    open();
    vote(a, b);
    vote(b, c);
    use(c, "protect", { targetId: b.id });
    expect(game.votes).toEqual({ [b.id]: c.id });
    expect(game.candidates).not.toContain(b.id);
    expect(game.candidates).toContain(c.id);
    close();
    expect(game.immunity).toEqual([]);
  });
});

describe("Возрождение", () => {
  it("сохраняет тайну карт, возвращает право раскрытия и голоса и допускает повторное исключение", () => {
    const { room, game, players: [a, b, c], act, open, vote, close, use } = setup();
    act(b, { type: "reveal", kind: "profession", round: 1 });
    const cards = structuredClone(b.cards);
    open();
    vote(a, b);
    close();
    const publicCards = () => playerView(room, a, 0).players.find((p) => p.id === b.id)!.cards;
    expect(publicCards().filter((card) => card.value)).toEqual(cards.filter((card) => card.revealed));
    act(a, { type: "next-round", round: 1 });
    act(a, { type: "reveal", kind: "bio", round: 2 });
    use(a, "revive", { targetId: b.id });
    expect(a.action).toBeUndefined();
    expect(b.alive).toBe(true);
    expect(b.cards).toEqual(cards);
    expect(publicCards().filter((card) => card.value)).toHaveLength(1);
    expect(game.eliminated).toEqual([]);
    expect(game.actions.at(-1)).toMatchObject({ actionId: "revive", targetId: b.id });
    expect(game.revealTarget).toBe(16);
    expect(game.revealedThisRound).toEqual({ [a.id]: 1 });
    act(b, { type: "reveal", kind: "bio", round: 2 });
    open();
    vote(b, c);
    vote(a, b);
    vote(c, b);
    close();
    expect(game.eliminated).toEqual([b.id]);
  });

  it("не расходует карту при попытке вернуть себя, живого игрока или изменить состав голосования", () => {
    const { game, players: [a, b, c], act, open, vote, close, use } = setup();
    open();
    vote(a, b);
    close();
    act(a, { type: "next-round", round: game.round });
    expect(() => use(a, "revive", { targetId: a.id })).toThrow("выбывшего");
    expect(() => use(a, "revive", { targetId: c.id })).toThrow("выбывшего");
    expect(() => use(b, "revive", { targetId: b.id })).toThrow("недоступна");
    open();
    expect(() => use(a, "revive", { targetId: b.id })).toThrow("до первого голосования");
    use(c, "cancel-vote");
    expect(() => use(a, "revive", { targetId: b.id })).toThrow("до первого голосования");
    expect(a.action?.id).toBe("revive");
    expect(b.alive).toBe(false);
  });
});
