import type { Services } from "../context.ts";
import { AvailabilityServiceImpl } from "../services/AvailabilityService/AvailabilityServiceImpl.ts";
import { DemoPhoneServiceImpl } from "../services/DemoPhoneService/DemoPhoneServiceImpl.ts";
import { GameServiceImpl } from "../services/GameService/GameServiceImpl.ts";
import { MessageServiceImpl } from "../services/MessageService/MessageServiceImpl.ts";
import { TeamServiceImpl } from "../services/TeamService/TeamServiceImpl.ts";
import type { LlmClient } from "../integrations/llm/LlmClient.ts";
import type { Clock } from "../time/Clock.ts";
import { FakeLlmClient } from "./FakeLlmClient.ts";
import { FakeSmsWebhookClient } from "./FakeSmsWebhookClient.ts";
import {
  FakeAvailabilityRepository,
  FakeGameRepository,
  FakeMessageRepository,
  FakePlayerRepository,
  FakeTeamRepository,
} from "./fakeRepositories.ts";
import { silentLogger } from "./silentLogger.ts";

const DEFAULT_NOW = new Date("2026-12-10T18:00:00Z");

/**
 * The real services over fake repositories, a fake model and a clock. The
 * repositories, model and webhook client come back too, so a test can arrange their state and
 * check what was stored.
 */
export const buildServices = (
  /** A fixed instant, or a function for a test that moves the clock. */
  now: Date | (() => Date) = DEFAULT_NOW,
  { llmClient = new FakeLlmClient() }: { llmClient?: LlmClient } = {},
) => {
  const repositories = {
    teamRepository: new FakeTeamRepository(),
    playerRepository: new FakePlayerRepository(),
    gameRepository: new FakeGameRepository(),
    messageRepository: new FakeMessageRepository(),
    availabilityRepository: new FakeAvailabilityRepository(),
  };
  const { teamRepository, playerRepository, gameRepository } = repositories;
  const clock: Clock = { now: typeof now === "function" ? now : () => now };
  const availabilityService = new AvailabilityServiceImpl(
    repositories.availabilityRepository,
    gameRepository,
    playerRepository,
    clock,
  );
  const teamService = new TeamServiceImpl(teamRepository, playerRepository);
  const gameService = new GameServiceImpl(
    gameRepository,
    teamRepository,
    playerRepository,
    repositories.availabilityRepository,
    repositories.messageRepository,
    clock,
  );
  const messageService = new MessageServiceImpl(
    teamRepository,
    playerRepository,
    gameRepository,
    repositories.messageRepository,
    availabilityService,
    gameService,
    llmClient,
    clock,
    silentLogger,
  );
  const smsWebhookClient = new FakeSmsWebhookClient((delivery) =>
    messageService.receive(delivery),
  );
  const services: Services = {
    teamService,
    gameService,
    availabilityService,
    messageService,
    demoPhoneService: new DemoPhoneServiceImpl(
      teamRepository,
      playerRepository,
      gameRepository,
      repositories.messageRepository,
      repositories.availabilityRepository,
      teamService,
      gameService,
      smsWebhookClient,
      { replayGapMs: 0 },
    ),
  };
  return { ...services, services, repositories, llmClient, smsWebhookClient };
};
