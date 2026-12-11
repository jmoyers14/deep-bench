import { inject, injectable } from "tsyringe";
import type {
  AuthClient,
  AuthIdentity,
} from "../../integrations/auth/AuthClient.ts";
import { AUTH_CLIENT_TOKEN } from "../../integrations/tokens.ts";
import type { AuthService } from "./AuthService.ts";

const BEARER_PREFIX = "Bearer ";

@injectable()
export class AuthServiceImpl implements AuthService {
  constructor(
    @inject(AUTH_CLIENT_TOKEN)
    private readonly authClient: AuthClient,
  ) {}

  async authenticate(authHeader: string | null): Promise<AuthIdentity | null> {
    const token = this.bearerTokenFrom(authHeader);
    if (token === null) {
      return null;
    }
    return this.authClient.verifySessionToken(token);
  }

  private bearerTokenFrom(authHeader: string | null): string | null {
    if (!authHeader?.startsWith(BEARER_PREFIX)) {
      return null;
    }
    return authHeader.slice(BEARER_PREFIX.length);
  }
}
