import type { ActionId } from "@bunker/shared";
import { requireRule, voting } from "./rules";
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
} satisfies Record<ActionId, ActionEffect>;

export function useAction(context: ActionContext): void {
  const { actor, game, input } = context;
  const card = actor.action;
  requireRule(actor.alive && card?.id === input.actionId, "Эта карта действия недоступна.");
  requireRule(game.phase === "reveal-round" || voting(game), "В этой фазе нельзя применять карты действия.");
  requireRule(game.round === input.round && game.ballotId === input.ballotId, "Раунд или голосование уже изменились.");

  effects[card.id](context);
  delete actor.action;
  game.actions.push({
    playerId: actor.id,
    actionId: card.id,
    title: card.title,
    ...(card.id === "exchange" || card.id === "force-reveal" ? { targetId: input.targetId } : {}),
  });
}
