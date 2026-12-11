import type { AuthIdentity } from "../../integrations/auth/AuthClient.ts";

/**
 * Authenticates a request from its Authorization header. Owns the Bearer scheme
 * and delegates verification to the AuthClient port, so it never references Clerk.
 */
export interface AuthService {
  authenticate(authHeader: string | null): Promise<AuthIdentity | null>;
}
