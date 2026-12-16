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

export function revealPlan(players: Player[], seats: number, fixed?: number, opened = 0) {
  // В одиночной отладочной партии нет исключений, но есть один раунд.
  const roundsLeft = Math.max(1, players.length - seats);
  // Одна закрытая характеристика каждого игрока остаётся тайной до конца партии.
  const revealable = players.reduce((total, player) => {
    const hidden = player.cards.filter((card) => !card.revealed).length;
    return total + Math.max(0, hidden - 1);
  }, opened);
  const target = Math.max(opened, fixed === undefined ? Math.ceil(revealable / roundsLeft) : Math.min(fixed, revealable));
  const limit = Math.ceil(target / Math.max(1, players.length));
  return {
    target,
    limits: Object.fromEntries(players.map((player) => [player.id, limit])),
  };
}
