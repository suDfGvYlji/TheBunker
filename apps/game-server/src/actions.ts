import type { ActionId } from "@bunker/shared";
import { logEvent } from "./rooms";
import { requireRule, voting } from "./rules";
import { copy, cure, disarm, redraw, revive, shuffle } from "./action/character";
import { cancelVote } from "./action/cancel-vote";
import { doubleVote } from "./action/double-vote";
import { exchange } from "./action/exchange";
import { forceReveal } from "./action/force-reveal";
import { immunity } from "./action/immunity";
import { peek } from "./action/peek";
import type { ActionContext, ActionEffect } from "./action/types";

const effects = {
  exchange,
  immunity,
  "cancel-vote": cancelVote,
  "double-vote": doubleVote,
  "force-reveal": forceReveal,
  peek,
  cure,
  redraw,
  copy,
  shuffle,
  disarm,
  protect: immunity,
  revive,
} satisfies Record<ActionId, ActionEffect>;

export function useAction(context: ActionContext): void {
  const { actor, game, input, room } = context;
  const card = actor.action;
  requireRule(actor.alive && card?.id === input.actionId, "Эта карта действия недоступна.");
  requireRule(game.phase === "reveal-round" || voting(game), "В этой фазе нельзя применять карты действия.");
  requireRule(game.round === input.round && game.ballotId === input.ballotId, "Раунд или голосование уже изменились.");

  effects[card.id](context);
  const publicTarget = ["exchange", "force-reveal", "protect", "disarm", "copy", "revive"].includes(card.id) ? input.targetId : undefined;
  const target = publicTarget ? room.players.get(publicTarget) : undefined;
  logEvent(room, "Карта", `${actor.nickname} · ${card.title}${target ? " → " + target.nickname : ""}`);
  if (card.id === "cancel-vote") logEvent(room, "Отмена", "Голоса сброшены. Обсуждение возобновлено.");
  delete actor.action;
  game.actions.push({
    playerId: actor.id,
    actionId: card.id,
    title: card.title,
    ...(publicTarget ? { targetId: publicTarget } : {}),
  });
}
