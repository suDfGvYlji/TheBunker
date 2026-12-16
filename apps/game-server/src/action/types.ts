import type { Command, GameState, Player, Room } from "@bunker/shared";
import type { Content } from "../content";

export type UseAction = Extract<Command, { type: "action" }>;
export type ActionContext = { room: Room; game: GameState; actor: Player; input: UseAction; content: Content };
export type ActionEffect = (context: ActionContext) => void;
