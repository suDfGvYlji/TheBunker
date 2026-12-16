import { targetOf } from "./target";
import type { ActionEffect } from "./types";
import { living, requireRule } from "../rules";

export const immunity: ActionEffect = (context) => {
  const { room, game, actor, input } = context;
  const target = input.actionId === "protect" ? targetOf(context) : actor;
  requireRule(!game.isRunoff, "Иммунитет можно применить до переголосования.");
  requireRule(!game.immunity.includes(target.id), "Иммунитет уже действует.");
  requireRule(living(room).length - game.immunity.length > 1, "Хотя бы один игрок должен остаться кандидатом.");
  game.immunity.push(target.id);
  game.candidates = game.candidates.filter((id) => id !== target.id);
  for (const [voter, candidate] of Object.entries(game.votes)) {
    if (candidate === target.id) delete game.votes[voter];
  }
};
