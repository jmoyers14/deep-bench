import type { Services } from "../context.ts";
import type { LlmClient } from "../integrations/llm/LlmClient.ts";
import { GameServiceImpl } from "../services/GameService/GameServiceImpl.ts";
import { PlayerServiceImpl } from "../services/PlayerService/PlayerServiceImpl.ts";
import { ScheduleImportServiceImpl } from "../services/ScheduleImportService/ScheduleImportServiceImpl.ts";
import { TeamServiceImpl } from "../services/TeamService/TeamServiceImpl.ts";
import type { Clock } from "../time/Clock.ts";
import { FakeLlmClient } from "./FakeLlmClient.ts";
import {
  FakeGameRepository,
  FakePlayerRepository,
  FakeTeamRepository,
} from "./fakeRepositories.ts";
import { silentLogger } from "./silentLogger.ts";

/** The real services over fake repositories, a fake model and a fixed clock. */
export const buildServices = (
  now = new Date("2026-12-10T18:00:00Z"),
  { llmClient = new FakeLlmClient() }: { llmClient?: LlmClient } = {},
): Services => {
  const teamRepository = new FakeTeamRepository();
  const playerRepository = new FakePlayerRepository();
  const gameRepository = new FakeGameRepository();
  const clock: Clock = { now: () => now };
  return {
    teamService: new TeamServiceImpl(teamRepository, playerRepository),
    playerService: new PlayerServiceImpl(playerRepository),
    gameService: new GameServiceImpl(gameRepository, teamRepository, clock),
    scheduleImportService: new ScheduleImportServiceImpl(
      llmClient,
      teamRepository,
      gameRepository,
      clock,
      silentLogger,
    ),
  };
};
