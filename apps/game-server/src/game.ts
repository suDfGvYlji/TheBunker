import { randomInt } from "node:crypto";
import { actionIds, cardLabels, cardKinds, minimumPlayers, type Command, type GameState, type Player, type PlayerView, type Room } from "@bunker/shared";
import { useAction } from "./actions";
import { dealBio } from "./bio";
import { cardValue } from "./card-levels";
import type { Content } from "./content";
import { createPlayer, getNicknameKey, logEvent } from "./rooms";
import { canRevealMore, living, pick, recordReveal, requireRule, revealUpToLimit, revealedTotal, voting } from "./rules";

export { RuleError } from "./rules";

function revealPlan(players: Player[], seats: number, fixed?: number) {
  // В одиночной отладочной партии нет исключений, но есть один раунд.
  const roundsLeft = Math.max(1, players.length - seats);
  // Одна закрытая характеристика каждого игрока остаётся тайной до конца партии.
  const revealable = players.reduce((total, player) => {
    const hidden = player.cards.filter((card) => !card.revealed).length;
    return total + Math.max(0, hidden - 1);
  }, 0);
  const target = fixed === undefined ? Math.ceil(revealable / roundsLeft) : Math.min(fixed, revealable);
  const limit = Math.ceil(target / Math.max(1, players.length));
  return {
    target,
    limits: Object.fromEntries(players.map((player) => [player.id, limit])),
  };
}

function start(room: Room, content: Content): void {
  requireRule(!room.game || room.game.phase === "finished", "Игра уже идёт.");
  const players = [...room.players.values()].filter((player) => player.participates && (player.socketId || player.isBot));
  const required = minimumPlayers(room.settings.debugMode);
  requireRule(players.length >= required, required === 1
    ? "Для старта нужен хотя бы один подключённый игрок с персонажем."
    : `Для старта нужно хотя бы ${required} подключённых игроков.`);
  const solo = players.length === 1;
  const seats = solo ? 1 : room.settings.bunkerSeats ?? Math.floor(players.length / 2);
  requireRule(solo || seats < players.length, "Мест в бункере должно быть меньше, чем игроков.");
  const bunkerTemplate = pick(content.bunkers);

  const selected = new Set(players);
  for (const player of room.players.values()) {
    player.alive = selected.has(player);
    player.cards = [];
    delete player.age;
    delete player.action;
    delete player.peeked;
    if (!player.alive) continue;
    const age = randomInt(18, 83);
    player.age = age;
    player.cards = cardKinds.map((kind) => ({
      kind,
      value: kind === "bio"
        ? dealBio(age)
        : cardValue(kind, pick(content.characteristics[kind]), age),
      revealed: false,
    }));
    // Количество названий у эффекта не влияет на его вероятность.
    const healthy = player.cards.some((card) => card.kind === "health" && card.value === "Идеально здоров");
    const actionId = pick(healthy ? actionIds.filter((id) => id !== "cure") : actionIds);
    player.action = pick(content.actions.filter((card) => card.id === actionId));
  }

  const plan = revealPlan(players, seats, room.settings.revealsPerRound);
  room.game = {
    phase: "reveal-round",
    round: 1,
    solo,
    seats,
    catastrophe: room.customScenario ?? pick(content.catastrophes),
    bunker: { ...bunkerTemplate, ...room.customBunker },
    revealedThisRound: {},
    revealTarget: plan.target,
    revealLimits: plan.limits,
    ballotId: room.game ? room.game.ballotId + 1 : 0,
    isRunoff: false,
    candidates: [],
    votes: {},
    immunity: [],
    doubleVotes: [],
    eliminated: [],
    actions: [],
  };
  logEvent(room, "Старт", `Началась партия. Игроков — ${players.length}, мест — ${seats}. Карты розданы.`);
}

function eligibleVoters(room: Room, game: GameState): Player[] {
  return living(room).filter((player) => game.candidates.some((id) => id !== player.id));
}

function leaders(game: GameState): string[] {
  const totals = new Map(game.candidates.map((id) => [id, 0]));
  const doubled = new Set(game.doubleVotes);
  for (const [voter, target] of Object.entries(game.votes)) {
    const current = totals.get(target);
    if (current !== undefined) totals.set(target, current + (doubled.has(voter) ? 2 : 1));
  }
  const max = Math.max(...totals.values());
  return game.candidates.filter((id) => totals.get(id) === max);
}

function finishGame(room: Room, game: GameState, survivors: Player[]): void {
  logEvent(room, "Финал", `В бункере остались: ${survivors.map((player) => player.nickname).join(", ")}.`);
  game.phase = "finished";
  delete game.timerEndsAt;
  delete game.timerRemainingMs;
  for (const player of survivors) revealUpToLimit(player);
}

function concludeBallot(room: Room, game: GameState, host?: Player): void {
  requireRule(Object.keys(game.votes).length > 0, "Дождитесь хотя бы одного голоса.");
  logEvent(room, "Подсчёт", host ? `${host.nickname} завершил голосование.` : "Все голоса получены. Автоматический подсчёт.");
  const tied = leaders(game);
  game.doubleVotes = [];
  game.votes = {};
  if (tied.length > 1) {
    game.phase = "revote";
    game.isRunoff = true;
    game.candidates = tied;
    logEvent(room, "Ничья", `Переголосование между кандидатами: ${tied.map((id) => room.players.get(id)?.nickname).join(", ")}.`);
    game.ballotId++;
    return;
  }
  const eliminated = room.players.get(tied[0]);
  requireRule(eliminated, "Кандидат отсутствует.");
  eliminated.alive = false;
  logEvent(room, "Итог", `${eliminated.nickname} выбывает. Характеристики раскрыты.`);
  revealUpToLimit(eliminated);
  game.eliminated.push(eliminated.id);
  game.immunity = [];
  game.candidates = [];
  const survivors = living(room);
  if (survivors.length === game.seats) finishGame(room, game, survivors);
  else game.phase = "elimination";
}

function openVoting(room: Room, game: GameState): void {
  const reopening = game.candidates.length > 0;
  if (!reopening) {
    game.candidates = living(room).filter((player) => !game.immunity.includes(player.id)).map((player) => player.id);
  }
  game.ballotId++;
  game.phase = reopening && game.isRunoff ? "revote" : "voting";
}

function nextRound(room: Room, game: GameState): void {
  game.phase = "reveal-round";
  game.round++;
  logEvent(room, "Раунд", "Начался новый раунд раскрытия и обсуждения.");
  game.isRunoff = false;
  game.revealedThisRound = {};
  const plan = revealPlan(living(room), game.seats, room.settings.revealsPerRound);
  game.revealTarget = plan.target;
  game.revealLimits = plan.limits;
}

function castVote(room: Room, game: GameState, player: Player, targetId: string): void {
  requireRule(targetId !== player.id, "Нельзя голосовать за себя.");
  requireRule(game.candidates.includes(targetId), "За этого игрока сейчас нельзя голосовать.");
  const previous = game.votes[player.id];
  if (previous !== targetId) {
    logEvent(room, "Голос", previous ? "Один из участников изменил голос." : "Получен тайный голос.");
  }
  game.votes[player.id] = targetId;
  if (eligibleVoters(room, game).every((voter) => !!game.votes[voter.id])) concludeBallot(room, game);
}

function addBot(room: Room, now: number): void {
  const players = [...room.players.values()];
  requireRule(players.filter((player) => player.participates).length < room.settings.maxPlayers,
    "В комнате больше нет свободных мест.");
  const nicknames = new Set(players.map((player) => getNicknameKey(player.nickname)));
  let number = 1;
  while (nicknames.has(getNicknameKey(`Бот ${number}`))) number++;
  const bot = createPlayer(`Бот ${number}`, true, now);
  bot.isBot = true;
  room.players.set(bot.id, bot);
  logEvent(room, "Лобби", `Ведущий добавил бота «${bot.nickname}».`);
}

function advanceBots(room: Room): void {
  const game = room.game;
  if (!room.settings.debugMode || !game) return;
  const survivors = living(room);
  if (game.phase === "reveal-round") {
    for (const bot of survivors.filter((player) => player.isBot)) {
      const remaining = Math.max(0, (game.revealLimits[bot.id] ?? 0) - (game.revealedThisRound[bot.id] ?? 0));
      for (const card of bot.cards.filter((card) => !card.revealed).slice(0, remaining)) {
        if (revealedTotal(game) >= game.revealTarget) return;
        card.revealed = true;
        recordReveal(game, bot.id);
        logEvent(room, "Раскрытие", `${bot.nickname} · ${cardLabels[card.kind]}: ${card.value}`);
      }
    }
    return;
  }

  while (voting(game)) {
    const bot = eligibleVoters(room, game).find((player) => player.isBot && !game.votes[player.id]);
    if (!bot) return;
    // Two opposing votes would always tie. Leave the host one vote to count.
    if (survivors.length === 2 && game.candidates.length === 2 &&
      (survivors.some((player) => !player.isBot) || Object.keys(game.votes).length > 0)) return;
    const candidates = game.candidates.filter((id) => id !== bot.id);
    const target = candidates.find((id) => room.players.get(id)?.isBot) ?? candidates[0];
    if (!target) return;
    castVote(room, game, bot, target);
  }
}

export function applyCommand(
  room: Room, player: Player, command: Command, content: Content, now: number, hostGraceMs: number,
): void {
  performCommand(room, player, command, content, now, hostGraceMs);
  advanceBots(room);
}

function performCommand(
  room: Room, player: Player, command: Command, content: Content, now: number, hostGraceMs: number,
): void {
  const host = () => requireRule(room.hostId === player.id, "Это действие доступно только ведущему.");
  switch (command.type) {
    case "start":
      host();
      start(room, content);
      return;
    case "add-bot":
    case "remove-bot":
      host();
      requireRule(room.settings.debugMode && !room.game, "Управление ботами доступно в отладочном лобби.");
      if (command.type === "add-bot") {
        addBot(room, now);
      } else {
        requireRule(room.players.get(command.targetId)?.isBot, "Такого бота нет в комнате.");
        logEvent(room, "Лобби", `Ведущий удалил бота «${room.players.get(command.targetId)?.nickname}».`);
        room.players.delete(command.targetId);
      }
      return;
    case "set-custom-scenario":
      host();
      requireRule(!room.game || room.game.phase === "finished", "Сценарий можно менять до начала игры или после её завершения.");
      room.customScenario = command.customScenario || undefined;
      logEvent(room, "Сценарий", room.customScenario ? "Ведущий задал свой сценарий." : "Ведущий выбрал случайный сценарий.");
      return;
    case "set-custom-bunker":
      host();
      requireRule(!room.game || room.game.phase === "finished", "Бункер можно менять до начала игры или после её завершения.");
      room.customBunker = Object.keys(command.customBunker).length > 0 ? command.customBunker : undefined;
      logEvent(room, "Бункер", room.customBunker ? "Ведущий изменил параметры бункера." : "Ведущий выбрал случайный бункер.");
      return;
    case "claim-host":
      requireRule(!player.isBot && player.participates && room.hostAbsentSince !== undefined &&
        now >= room.hostAbsentSince + hostGraceMs, "Ведущий ещё может вернуться.");
      room.hostId = player.id;
      logEvent(room, "Ведущий", `${player.nickname} принял управление комнатой.`);
      delete room.hostAbsentSince;
      return;
  }

  const game = room.game;
  requireRule(game, "Игра ещё не началась.");
  if ("round" in command) requireRule(game.round === command.round, "Раунд уже изменился.");

  switch (command.type) {
    case "reveal": {
      requireRule(game.phase === "reveal-round" && player.alive, "Сейчас нельзя открывать карты.");
      const card = player.cards.find((item) => item.kind === command.kind);
      requireRule(card && !card.revealed, "Карта уже раскрыта.");
      requireRule(canRevealMore(player), "У персонажа уже раскрыто максимальное число характеристик.");
      requireRule((game.revealedThisRound[player.id] ?? 0) < (game.revealLimits[player.id] ?? 0),
        "Лимит раскрытий для игрока в этом раунде исчерпан.");
      requireRule(revealedTotal(game) < game.revealTarget, "Лимит раскрытий за раунд исчерпан.");
      card.revealed = true;
      recordReveal(game, player.id);
      logEvent(room, "Раскрытие", `${player.nickname} · ${cardLabels[card.kind]}: ${card.value}`);
      return;
    }
    case "open-voting":
      host();
      requireRule(!game.solo && game.phase === "reveal-round" && game.ballotId === command.ballotId, "Сейчас нельзя начать голосование.");
      openVoting(room, game);
      logEvent(room, "Выбор", game.isRunoff ? "Ведущий возобновил переголосование." : "Ведущий открыл тайное голосование.");
      return;
    case "finish-solo":
      host();
      requireRule(game.solo && game.phase === "reveal-round" && game.ballotId === command.ballotId,
        "Завершить без голосования можно только текущую одиночную отладочную партию.");
      finishGame(room, game, living(room));
      return;
    case "vote": {
      requireRule(voting(game) && game.ballotId === command.ballotId && player.alive, "Голосование недоступно.");
      castVote(room, game, player, command.targetId);
      return;
    }
    case "close-voting":
      host();
      requireRule(voting(game) && game.ballotId === command.ballotId, "Голосование уже изменилось.");
      concludeBallot(room, game, player);
      return;
    case "next-round":
      host();
      requireRule(game.phase === "elimination", "Следующий раунд пока недоступен.");
      nextRound(room, game);
      return;
    case "start-timer":
      host();
      requireRule(game.phase !== "finished", "Таймер доступен только во время игры.");
      requireRule(game.timerRemainingMs === undefined && (!game.timerEndsAt || game.timerEndsAt <= now), "Таймер уже запущен.");
      delete game.timerRemainingMs;
      game.timerEndsAt = now + command.seconds * 1000;
      logEvent(room, "Таймер", `Ведущий запустил таймер на ${command.seconds} сек.`);
      return;
    case "add-timer":
      host();
      requireRule(game.phase !== "finished", "Таймер доступен только во время игры.");
      requireRule(game.timerRemainingMs !== undefined || (game.timerEndsAt !== undefined && game.timerEndsAt > now),
        "Таймер уже остановлен.");
      if (game.timerRemainingMs !== undefined) {
        game.timerRemainingMs += command.seconds * 1000;
      } else if (game.timerEndsAt !== undefined) {
        game.timerEndsAt += command.seconds * 1000;
      }
      logEvent(room, "Таймер", `Ведущий добавил ${command.seconds} сек. к таймеру.`);
      return;
    case "pause-timer":
      host();
      requireRule(game.phase !== "finished", "Таймер доступен только во время игры.");
      if (game.timerRemainingMs !== undefined) {
        game.timerEndsAt = now + game.timerRemainingMs;
        delete game.timerRemainingMs;
        logEvent(room, "Таймер", "Ведущий возобновил таймер.");
        return;
      }
      requireRule(game.timerEndsAt !== undefined && game.timerEndsAt > now, "Таймер уже остановлен.");
      game.timerRemainingMs = game.timerEndsAt - now;
      delete game.timerEndsAt;
      logEvent(room, "Таймер", "Ведущий поставил таймер на паузу.");
      return;
    case "stop-timer":
      host();
      requireRule(game.phase !== "finished", "Таймер доступен только во время игры.");
      requireRule(game.timerEndsAt !== undefined || game.timerRemainingMs !== undefined, "Таймер уже остановлен.");
      delete game.timerEndsAt;
      delete game.timerRemainingMs;
      logEvent(room, "Таймер", "Ведущий остановил таймер.");
      return;
    case "action":
      useAction({ room, game, actor: player, input: command, content });
  }
}

export function playerView(
  room: Room,
  player: Player,
  hostGraceMs: number,
  preview?: PlayerView["preview"],
  now = Date.now(),
): PlayerView {
  const game = room.game;
  const isHost = !preview && player.id === room.hostId;
  return {
    events: room.events.map((event) => ({ ...event })),
    code: room.code,
    preview,
    settings: { ...room.settings },
    ...(isHost && (!game || game.phase === "finished") ? {
      customScenario: room.customScenario ?? "",
      customBunker: { ...room.customBunker },
    } : {}),
    hostId: room.hostId,
    hostTransferAt: room.hostAbsentSince === undefined ? undefined : room.hostAbsentSince + hostGraceMs,
    phase: game?.phase ?? "lobby",
    players: [...room.players.values()].map((item) => ({
      id: item.id,
      nickname: item.nickname,
      isBot: item.isBot,
      connected: Boolean(item.socketId || item.isBot),
      participates: item.participates,
      alive: item.alive,
      cards: item.cards.map(({ kind, value, revealed }) => ({
        kind,
        revealed,
        ...(revealed || item.id === player.id ? { value } : {}),
      })),
      progress: (isHost || item.id === player.id) && game && item.alive ? {
        revealed: game.revealedThisRound[item.id] ?? 0,
        required: game.revealLimits[item.id] ?? 0,
      } : undefined,
    })),
    self: {
      id: player.id,
      cards: player.cards.map((card) => ({ ...card })),
      action: player.action ? { ...player.action } : undefined,
      peeked: player.peeked ? { playerId: player.peeked.playerId, card: { ...player.peeked.card } } : undefined,
      vote: game?.votes[player.id],
    },
    game: game ? {
      round: game.round,
      solo: game.solo,
      seats: game.seats,
      catastrophe: game.catastrophe,
      bunker: { ...game.bunker },
      ballotId: game.ballotId,
      candidates: [...game.candidates],
      voted: Object.keys(game.votes).length,
      eligibleVoters: voting(game) ? eligibleVoters(room, game).length : 0,
      eliminated: [...game.eliminated],
      actions: game.actions.map((action) => ({ ...action })),
      revealProgress: { revealed: revealedTotal(game), required: game.revealTarget },
      timer: game.timerRemainingMs !== undefined
        ? { paused: true, remainingMs: game.timerRemainingMs }
        : game.timerEndsAt === undefined ? undefined : { endsAt: game.timerEndsAt, serverNow: now },
    } : undefined,
  };
}
