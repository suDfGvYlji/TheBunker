import { randomInt } from "node:crypto";
import type { GameState, Player, Room } from "@bunker/shared";

export class RuleError extends Error {}

export function requireRule(condition: unknown, message: string): asserts condition {
  if (!condition) throw new RuleError(message);
}

export function pick<T>(items: readonly T[]): T {
  return items[randomInt(items.length)];
}

export function living(room: Room): Player[] {
  return [...room.players.values()].filter((player) => player.alive);
}

export function voting(game: GameState): boolean {
  return game.phase === "voting" || game.phase === "revote";
}

export function recordReveal(game: GameState, playerId: string): void {
  if (game.phase === "reveal-round") {
    game.revealedThisRound[playerId] = (game.revealedThisRound[playerId] ?? 0) + 1;
  }
}
