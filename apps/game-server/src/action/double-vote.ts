import type { ActionEffect } from "./types";

export const doubleVote: ActionEffect = ({ game, actor }) => {
  game.doubleVotes.push(actor.id);
};
