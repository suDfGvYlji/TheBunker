import { cardLabels } from "@bunker/shared";
import { logEvent } from "../rooms";
import type { ActionEffect } from "./types";
import { recordReveal } from "../rules";
import { hiddenCard, targetOf } from "./target";

export const forceReveal: ActionEffect = (context) => {
  const target = targetOf(context);
  const card = hiddenCard(target);
  card.revealed = true;
  logEvent(context.room, "Раскрытие", `${target.nickname} · ${cardLabels[card.kind]}: ${card.value} (принудительно)`);
  recordReveal(context.game, target.id);
};
