import { verifyToken } from "@clerk/backend";
import { inject, injectable } from "tsyringe";
import { LOGGER_TOKEN, type Logger } from "../../logging/Logger.ts";
import type { AuthClient, AuthIdentity } from "./AuthClient.ts";
import { CLERK_CONFIG_TOKEN, type ClerkConfig } from "./clerkConfig.ts";

/**
 * Clerk adapter for the AuthClient port: the only file that imports the Clerk
 * SDK, so Clerk could be swapped without touching a service.
 */
@injectable()
export class ClerkClient implements AuthClient {
  constructor(
    @inject(CLERK_CONFIG_TOKEN)
    private readonly config: ClerkConfig,
    @inject(LOGGER_TOKEN)
    private readonly logger: Logger,
  ) {}

  async verifySessionToken(token: string): Promise<AuthIdentity | null> {
    try {
      const claims = await verifyToken(token, {
        secretKey: this.config.secretKey,
      });
      return { userId: claims.sub };
    } catch (error) {
      // Still an ordinary 401, but logged: a bad secret key would otherwise be
      // indistinguishable from an expired token.
      this.logger.warn({ err: error }, "ClerkClient.verifySessionToken failed");
      return null;
    }
  }
}
