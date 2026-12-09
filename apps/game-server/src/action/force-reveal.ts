import type { ActionEffect } from "./types";
import { recordReveal } from "../rules";
import { hiddenCard, targetOf } from "./target";

export const forceReveal: ActionEffect = (context) => {
  const target = targetOf(context);
  hiddenCard(target).revealed = true;
  recordReveal(context.game, target.id);
};
