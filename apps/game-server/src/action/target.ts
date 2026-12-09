import type { Player } from "@bunker/shared";
import { pick, requireRule } from "../rules";
import type { ActionContext } from "./types";

export function targetOf({ room, actor, input }: ActionContext): Player {
  const target = input.targetId ? room.players.get(input.targetId) : undefined;
  requireRule(target?.alive && target.id !== actor.id, "Выберите другого участника, который остаётся в игре.");
  return target;
}

export function hiddenCard(target: Player) {
  const hidden = target.cards.filter((card) => !card.revealed);
  requireRule(hidden.length, "У этого игрока уже открыты все карты.");
  return pick(hidden);
}
