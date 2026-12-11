import type { AuthIdentity } from "./integrations/auth/AuthClient.ts";
import type { Logger } from "./logging/Logger.ts";
import type { GameService } from "./services/GameService/GameService.ts";
import type { ScheduleImportService } from "./services/ScheduleImportService/ScheduleImportService.ts";
import type { PlayerService } from "./services/PlayerService/PlayerService.ts";
import type { TeamService } from "./services/TeamService/TeamService.ts";

/** The services the tRPC edge calls, by interface. */
export interface Services {
  teamService: TeamService;
  playerService: PlayerService;
  gameService: GameService;
  scheduleImportService: ScheduleImportService;
}

/**
 * Request context. Imports only types (no container, decorators or runtime
 * globals) so the web can consume the AppRouter type without pulling the server
 * into its compile.
 */
export interface Context {
  auth: AuthIdentity | null;
  log: Logger;
  services: Services;
}
