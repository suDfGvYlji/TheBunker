import type { ActionEffect } from "./types";
import { requireRule, voting } from "../rules";

export const cancelVote: ActionEffect = ({ game }) => {
  requireRule(voting(game), "Отменить можно только текущее голосование.");
  game.votes = {};
  game.phase = "reveal-round";
};
