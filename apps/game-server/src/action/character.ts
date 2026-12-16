import { randomInt } from "node:crypto";
import { cardValue } from "../card-levels";
import { living, pick, requireRule, revealedTotal, revealPlan } from "../rules";
import { targetOf } from "./target";
import type { ActionContext, ActionEffect } from "./types";

function selectedCard({ actor, input }: ActionContext) {
  const { kind } = input;
  requireRule(kind && kind !== "bio", "Выберите характеристику, кроме пола и возраста.");
  const card = actor.cards.find((item) => item.kind === kind && !item.revealed);
  requireRule(card, "Выберите свою закрытую характеристику.");
  return { card, kind };
}

export const cure: ActionEffect = ({ actor }) => {
  const health = actor.cards.find((card) => card.kind === "health");
  requireRule(health && health.value !== "Идеально здоров", "Персонаж уже здоров.");
  health.value = "Идеально здоров";
};

export const redraw: ActionEffect = (context) => {
  const { card, kind } = selectedCard(context);
  const { actor, content } = context;
  requireRule(actor.age !== undefined, "Возраст персонажа не задан.");
  const options = content.characteristics[kind].filter((value) => value !== card.value && !card.value.startsWith(value + " · "));
  requireRule(options.length, "В колоде нет другой характеристики.");
  card.value = cardValue(kind, pick(options), actor.age, card.value !== "Идеально здоров");
};

export const copy: ActionEffect = (context) => {
  const { card, kind } = selectedCard(context);
  const source = targetOf(context).cards.find((item) => item.kind === kind && !item.revealed);
  requireRule(source, "Характеристика другого игрока должна быть закрыта.");
  card.value = source.value;
};

export const shuffle: ActionEffect = (context) => {
  const { kind } = selectedCard(context);
  const cards = living(context.room).flatMap((player) =>
    player.cards.filter((card) => card.kind === kind && !card.revealed));
  requireRule(cards.length >= 2, "Нужны хотя бы две закрытые карты этого типа.");
  // Алгоритм Саттоло образует один цикл, поэтому никто не получит свою карту.
  for (let i = cards.length - 1; i > 0; i--) {
    const j = randomInt(i);
    [cards[i].value, cards[j].value] = [cards[j].value, cards[i].value];
  }
};

export const disarm: ActionEffect = (context) => {
  const target = targetOf(context);
  requireRule(target.action, "У этого игрока уже нет карты действия.");
  delete target.action;
};

export const revive: ActionEffect = ({ actor, game, input, room }) => {
  requireRule(game.phase === "reveal-round" && !game.candidates.length,
    "Возрождение доступно только до первого голосования раунда.");
  const target = input.targetId && room.players.get(input.targetId);
  requireRule(target && target !== actor && !target.alive && game.eliminated.includes(target.id),
    "Выберите другого выбывшего игрока.");
  target.alive = true;
  game.eliminated = game.eliminated.filter((id) => id !== target.id);
  const plan = revealPlan(living(room), game.seats, room.settings.revealsPerRound, revealedTotal(game));
  game.revealTarget = plan.target;
  game.revealLimits = plan.limits;
};
