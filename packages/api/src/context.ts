import type { AuthIdentity } from "./integrations/auth/AuthClient.ts";
import type { Logger } from "./logging/Logger.ts";
import type { AvailabilityService } from "./services/AvailabilityService/AvailabilityService.ts";
import type { DemoPhoneService } from "./services/DemoPhoneService/DemoPhoneService.ts";
import type { GameService } from "./services/GameService/GameService.ts";
import type { MessageService } from "./services/MessageService/MessageService.ts";
import type { TeamService } from "./services/TeamService/TeamService.ts";

/** The services the tRPC edge calls, by interface. */
export interface Services {
  teamService: TeamService;
  gameService: GameService;
  availabilityService: AvailabilityService;
  messageService: MessageService;
  demoPhoneService: DemoPhoneService;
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
