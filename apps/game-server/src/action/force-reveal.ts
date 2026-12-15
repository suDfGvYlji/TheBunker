import { cardLabels } from "@bunker/shared";
import { logEvent } from "../rooms";
import type { ActionEffect } from "./types";
import { canRevealMore, recordReveal, requireRule, revealedTotal } from "../rules";
import { hiddenCard, targetOf } from "./target";

export const forceReveal: ActionEffect = (context) => {
  requireRule(revealedTotal(context.game) < context.game.revealTarget, "Лимит раскрытий за раунд исчерпан.");
  const target = targetOf(context);
  requireRule(canRevealMore(target), "У выбранного игрока уже раскрыто максимальное число характеристик.");
  requireRule((context.game.revealedThisRound[target.id] ?? 0) < (context.game.revealLimits[target.id] ?? 0),
    "Лимит раскрытий для игрока в этом раунде исчерпан.");
  const card = hiddenCard(target);
  card.revealed = true;
  logEvent(context.room, "Раскрытие", `${target.nickname} · ${cardLabels[card.kind]}: ${card.value} (принудительно)`);
  recordReveal(context.game, target.id);
};
