import type { ActionEffect } from "./types";
import { requireRule } from "../rules";
import { targetOf } from "./target";

export const exchange: ActionEffect = ({ actor, input, ...context }) => {
  const target = targetOf({ actor, input, ...context });
  const first = actor.cards.find((card) => card.kind === input.kind && !card.revealed);
  const second = target.cards.find((card) => card.kind === input.kind && !card.revealed);
  requireRule(first && second, "Для обмена обе карты выбранного типа должны быть закрыты.");
  if (input.kind === "bio") [actor.age, target.age] = [target.age, actor.age];
  [first.value, second.value] = [second.value, first.value];
};
