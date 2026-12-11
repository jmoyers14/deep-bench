import type { Services } from "../context.ts";
import { GameServiceImpl } from "../services/GameService/GameServiceImpl.ts";
import { TeamServiceImpl } from "../services/TeamService/TeamServiceImpl.ts";
import type { Clock } from "../time/Clock.ts";
import {
  FakeGameRepository,
  FakePlayerRepository,
  FakeTeamRepository,
} from "./fakeRepositories.ts";

/**
 * The real services over fake repositories. `now` is a fixed instant, or a
 * function for a test that moves the clock.
 */
export const buildServices = (
  now: Date | (() => Date) = new Date("2026-12-10T18:00:00Z"),
): Services => {
  const teamRepository = new FakeTeamRepository();
  const playerRepository = new FakePlayerRepository();
  const gameRepository = new FakeGameRepository();
  const clock: Clock = { now: typeof now === "function" ? now : () => now };
  return {
    teamService: new TeamServiceImpl(teamRepository, playerRepository),
    gameService: new GameServiceImpl(gameRepository, teamRepository, clock),
  };
};
