import type { Game } from "../data-access/repositories/GameRepository/GameRepository.ts";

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
  games.filter((game) => game.opponent === opponent && game.startsAt > now);
