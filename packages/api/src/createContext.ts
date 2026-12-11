import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import type { Context } from "./context.ts";
import { LOGGER_TOKEN, type Logger } from "./logging/Logger.ts";
import type { AuthService } from "./services/AuthService/AuthService.ts";
import type { AvailabilityService } from "./services/AvailabilityService/AvailabilityService.ts";
import type { DemoPhoneService } from "./services/DemoPhoneService/DemoPhoneService.ts";
import type { GameService } from "./services/GameService/GameService.ts";
import {
  AUTH_SERVICE_TOKEN,
  AVAILABILITY_SERVICE_TOKEN,
  container,
  DEMO_PHONE_SERVICE_TOKEN,
  GAME_SERVICE_TOKEN,
  MESSAGE_SERVICE_TOKEN,
  TEAM_SERVICE_TOKEN,
} from "./services/index.ts";
import type { MessageService } from "./services/MessageService/MessageService.ts";
import type { TeamService } from "./services/TeamService/TeamService.ts";

/**
 * Runs per request: authenticates the caller, binds a request-scoped logger,
 * and hands the edge its services.
 * Lives apart from the Context type so only the server entry imports the container.
 */
export const createContext = async ({
  req,
}: FetchCreateContextFnOptions): Promise<Context> => {
  const authService = container.resolve<AuthService>(AUTH_SERVICE_TOKEN);
  const auth = await authService.authenticate(req.headers.get("authorization"));
  const log = container.resolve<Logger>(LOGGER_TOKEN).child({
    requestId: crypto.randomUUID(),
    userId: auth?.userId ?? null,
  });
  const services = {
    teamService: container.resolve<TeamService>(TEAM_SERVICE_TOKEN),
    gameService: container.resolve<GameService>(GAME_SERVICE_TOKEN),
    availabilityService: container.resolve<AvailabilityService>(
      AVAILABILITY_SERVICE_TOKEN,
    ),
    messageService: container.resolve<MessageService>(MESSAGE_SERVICE_TOKEN),
    demoPhoneService: container.resolve<DemoPhoneService>(
      DEMO_PHONE_SERVICE_TOKEN,
    ),
  };
  return { auth, log, services };
};
