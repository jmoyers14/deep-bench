import "reflect-metadata"; // must load before any decorated class is used
import { container as rootContainer, instanceCachingFactory } from "tsyringe";
import {
  SERVER_CONFIG_TOKEN,
  loadServerConfig,
} from "../config/serverConfig.ts";
import {
  DATABASE_CONFIG_TOKEN,
  loadDatabaseConfig,
} from "../data-access/databaseConfig.ts";
import { ClerkClient } from "../integrations/auth/ClerkClient.ts";
import {
  CLERK_CONFIG_TOKEN,
  loadClerkConfig,
} from "../integrations/auth/clerkConfig.ts";
import { AvailabilityRepositoryImpl } from "../data-access/repositories/AvailabilityRepository/AvailabilityRepositoryImpl.ts";
import { GameRepositoryImpl } from "../data-access/repositories/GameRepository/GameRepositoryImpl.ts";
import { MessageRepositoryImpl } from "../data-access/repositories/MessageRepository/MessageRepositoryImpl.ts";
import { PlayerRepositoryImpl } from "../data-access/repositories/PlayerRepository/PlayerRepositoryImpl.ts";
import { TeamRepositoryImpl } from "../data-access/repositories/TeamRepository/TeamRepositoryImpl.ts";
import {
  AVAILABILITY_REPOSITORY_TOKEN,
  GAME_REPOSITORY_TOKEN,
  MESSAGE_REPOSITORY_TOKEN,
  PLAYER_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../data-access/tokens.ts";
import { AnthropicClient } from "../integrations/llm/AnthropicClient.ts";
import {
  ANTHROPIC_CONFIG_TOKEN,
  loadAnthropicConfig,
} from "../integrations/llm/anthropicConfig.ts";
import { HttpSmsWebhookClient } from "../integrations/sms/HttpSmsWebhookClient.ts";
import {
  AUTH_CLIENT_TOKEN,
  LLM_CLIENT_TOKEN,
  SMS_WEBHOOK_CLIENT_TOKEN,
} from "../integrations/tokens.ts";
import { LOGGER_TOKEN } from "../logging/Logger.ts";
import { rootLogger } from "../logging/pinoLogger.ts";
import { CLOCK_TOKEN, systemClock } from "../time/Clock.ts";
import { AvailabilityServiceImpl } from "./AvailabilityService/AvailabilityServiceImpl.ts";
import { AuthServiceImpl } from "./AuthService/AuthServiceImpl.ts";
import { GameServiceImpl } from "./GameService/GameServiceImpl.ts";
import { DEMO_PHONE_CONFIG_TOKEN } from "./DemoPhoneService/DemoPhoneService.ts";
import { DemoPhoneServiceImpl } from "./DemoPhoneService/DemoPhoneServiceImpl.ts";
import { MessageServiceImpl } from "./MessageService/MessageServiceImpl.ts";
import { TeamServiceImpl } from "./TeamService/TeamServiceImpl.ts";
import {
  AUTH_SERVICE_TOKEN,
  AVAILABILITY_SERVICE_TOKEN,
  DEMO_PHONE_SERVICE_TOKEN,
  GAME_SERVICE_TOKEN,
  MESSAGE_SERVICE_TOKEN,
  TEAM_SERVICE_TOKEN,
} from "./tokens.ts";

// The composition root. A child container keeps these bindings out of
// tsyringe's global one, so tests that build their own instances stay isolated.
const container = rootContainer.createChildContainer();

// Config slices are lazy so each is validated only when first resolved.
container.register(SERVER_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadServerConfig()),
});
container.register(DATABASE_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadDatabaseConfig()),
});
container.register(CLERK_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadClerkConfig()),
});
container.register(ANTHROPIC_CONFIG_TOKEN, {
  useFactory: instanceCachingFactory(() => loadAnthropicConfig()),
});
container.register(LOGGER_TOKEN, { useValue: rootLogger });
container.register(CLOCK_TOKEN, { useValue: systemClock });
// About a second apart, as docs/ux.md asks, so the dashboard fills in visibly.
container.register(DEMO_PHONE_CONFIG_TOKEN, {
  useValue: { replayGapMs: 1_000 },
});

container.registerSingleton(AUTH_CLIENT_TOKEN, ClerkClient);
container.registerSingleton(LLM_CLIENT_TOKEN, AnthropicClient);
container.registerSingleton(SMS_WEBHOOK_CLIENT_TOKEN, HttpSmsWebhookClient);

container.registerSingleton(TEAM_REPOSITORY_TOKEN, TeamRepositoryImpl);
container.registerSingleton(PLAYER_REPOSITORY_TOKEN, PlayerRepositoryImpl);
container.registerSingleton(GAME_REPOSITORY_TOKEN, GameRepositoryImpl);
container.registerSingleton(MESSAGE_REPOSITORY_TOKEN, MessageRepositoryImpl);
container.registerSingleton(
  AVAILABILITY_REPOSITORY_TOKEN,
  AvailabilityRepositoryImpl,
);

container.registerSingleton(AUTH_SERVICE_TOKEN, AuthServiceImpl);
container.registerSingleton(TEAM_SERVICE_TOKEN, TeamServiceImpl);
container.registerSingleton(GAME_SERVICE_TOKEN, GameServiceImpl);
container.registerSingleton(
  AVAILABILITY_SERVICE_TOKEN,
  AvailabilityServiceImpl,
);
container.registerSingleton(MESSAGE_SERVICE_TOKEN, MessageServiceImpl);
container.registerSingleton(DEMO_PHONE_SERVICE_TOKEN, DemoPhoneServiceImpl);

export { container };
export * from "./tokens.ts";
