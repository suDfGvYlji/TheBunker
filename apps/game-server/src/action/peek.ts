import type { ActionEffect } from "./types";
import { hiddenCard, targetOf } from "./target";

export const peek: ActionEffect = (context) => {
  const target = targetOf(context);
  context.actor.peeked = { playerId: target.id, card: { ...hiddenCard(target) } };
};
