import type { Game } from "../data-access/repositories/GameRepository/GameRepository.ts";

/**
 * What makes two opponents the same team: captains type them by hand, so
 * "sin bin" and "Sin Bin" are one.
 */
export const opponentKeyOf = (opponent: string): string =>
  opponent.toLowerCase();

/**
 * The games still to start against one opponent, soonest first: what "out vs
 * Sin Bin" covers. Shared so the count the captain is shown and the games the
 * decision marks are the same games.
 */
export const upcomingGamesVs = (
  games: Game[],
  opponent: string,
  now: Date,
): Game[] =>
  games.filter(
    (game) =>
      opponentKeyOf(game.opponent) === opponentKeyOf(opponent) &&
      game.startsAt > now,
  );
