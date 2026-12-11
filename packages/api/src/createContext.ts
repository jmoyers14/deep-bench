import type { FetchCreateContextFnOptions } from "@trpc/server/adapters/fetch";
import type { Context } from "./context.ts";
import { LOGGER_TOKEN, type Logger } from "./logging/Logger.ts";
import type { AuthService } from "./services/AuthService/AuthService.ts";
import type { GameService } from "./services/GameService/GameService.ts";
import {
  AUTH_SERVICE_TOKEN,
  container,
  GAME_SERVICE_TOKEN,
  PLAYER_SERVICE_TOKEN,
  SCHEDULE_IMPORT_SERVICE_TOKEN,
  TEAM_SERVICE_TOKEN,
} from "./services/index.ts";
import type { PlayerService } from "./services/PlayerService/PlayerService.ts";
import type { ScheduleImportService } from "./services/ScheduleImportService/ScheduleImportService.ts";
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
    playerService: container.resolve<PlayerService>(PLAYER_SERVICE_TOKEN),
    gameService: container.resolve<GameService>(GAME_SERVICE_TOKEN),
    scheduleImportService: container.resolve<ScheduleImportService>(
      SCHEDULE_IMPORT_SERVICE_TOKEN,
    ),
  };
  return { auth, log, services };
};
