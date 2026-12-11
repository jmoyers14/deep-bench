import type { AuthIdentity } from "./integrations/auth/AuthClient.ts";
import type { Logger } from "./logging/Logger.ts";

/**
 * Request context. Imports only types (no container, decorators or runtime
 * globals) so the web can consume the AppRouter type without pulling the server
 * into its compile. Later chunks add service interfaces under `services`.
 */
export interface Context {
  auth: AuthIdentity | null;
  log: Logger;
}
