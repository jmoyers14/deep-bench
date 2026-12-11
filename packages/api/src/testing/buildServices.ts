import type { Services } from "../context.ts";
import { GameServiceImpl } from "../services/GameService/GameServiceImpl.ts";
import { TeamServiceImpl } from "../services/TeamService/TeamServiceImpl.ts";
import type { Clock } from "../time/Clock.ts";
import {
  FakeAvailabilityRepository,
  FakeGameRepository,
  FakeMessageRepository,
  FakePlayerRepository,
  FakeTeamRepository,
} from "./fakeRepositories.ts";

/**
 * The real services over fake repositories and a fixed clock. The repositories
 * come back too, so a test can arrange stored messages and availability.
 */
export const buildServices = (now = new Date("2026-12-10T18:00:00Z")) => {
  const repositories = {
    team: new FakeTeamRepository(),
    player: new FakePlayerRepository(),
    game: new FakeGameRepository(),
    message: new FakeMessageRepository(),
    availability: new FakeAvailabilityRepository(),
  };
  const clock: Clock = { now: () => now };
  const services: Services = {
    teamService: new TeamServiceImpl(repositories.team, repositories.player),
    gameService: new GameServiceImpl(
      repositories.game,
      repositories.team,
      repositories.player,
      repositories.availability,
      repositories.message,
      clock,
    ),
  };
  return { ...services, repositories };
};
