import type { ActionEffect } from "./types";
import { living, requireRule } from "../rules";

export const immunity: ActionEffect = ({ room, game, actor }) => {
  requireRule(!game.isRunoff, "Иммунитет можно применить до переголосования.");
  requireRule(!game.immunity.includes(actor.id), "Иммунитет уже действует.");
  requireRule(living(room).length - game.immunity.length > 1, "Хотя бы один игрок должен остаться кандидатом.");
  game.immunity.push(actor.id);
  game.candidates = game.candidates.filter((id) => id !== actor.id);
  for (const [voter, target] of Object.entries(game.votes)) {
    if (target === actor.id) delete game.votes[voter];
  }
};
