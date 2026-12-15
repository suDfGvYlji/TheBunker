import { randomInt } from "node:crypto";
import { maxRevealedPerPlayer, type GameState, type Player, type Room } from "@bunker/shared";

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

export function revealedTotal(game: GameState): number {
  return Object.values(game.revealedThisRound).reduce((sum, count) => sum + count, 0);
}

export function recordReveal(game: GameState, playerId: string): void {
  game.revealedThisRound[playerId] = (game.revealedThisRound[playerId] ?? 0) + 1;
}

export function canRevealMore(player: Player): boolean {
  return player.cards.filter((card) => card.revealed).length < maxRevealedPerPlayer;
}

export function revealUpToLimit(player: Player): void {
  let revealed = player.cards.filter((card) => card.revealed).length;
  for (const card of player.cards) {
    if (revealed >= maxRevealedPerPlayer) break;
    if (card.revealed) continue;
    card.revealed = true;
    revealed++;
  }
}
