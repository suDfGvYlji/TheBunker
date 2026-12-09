import type { Command, GameState, Player, Room } from "@bunker/shared";

export type UseAction = Extract<Command, { type: "action" }>;
export type ActionContext = { room: Room; game: GameState; actor: Player; input: UseAction };
export type ActionEffect = (context: ActionContext) => void;
