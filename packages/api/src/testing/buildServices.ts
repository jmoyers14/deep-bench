import type { Services } from "../context.ts";
import { ScheduleServiceImpl } from "../services/ScheduleService/ScheduleServiceImpl.ts";
import { PlayerServiceImpl } from "../services/PlayerService/PlayerServiceImpl.ts";
import { TeamServiceImpl } from "../services/TeamService/TeamServiceImpl.ts";
import type { Clock } from "../time/Clock.ts";
import {
  FakeGameRepository,
  FakePlayerRepository,
  FakeTeamRepository,
} from "./fakeRepositories.ts";

/** The real services over fake repositories and a fixed clock. */
export const buildServices = (
  now = new Date("2026-12-10T18:00:00Z"),
): Services => {
  const teamRepository = new FakeTeamRepository();
  const playerRepository = new FakePlayerRepository();
  const gameRepository = new FakeGameRepository();
  const clock: Clock = { now: () => now };
  return {
    teamService: new TeamServiceImpl(teamRepository, playerRepository),
    playerService: new PlayerServiceImpl(playerRepository),
    scheduleService: new ScheduleServiceImpl(
      gameRepository,
      teamRepository,
      clock,
    ),
  };
};
