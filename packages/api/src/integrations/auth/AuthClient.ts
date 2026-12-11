/**
 * Vendor-neutral identity returned after verifying a session token. Free of SDK
 * types: this is the shape the rest of the app speaks, whichever provider sits
 * behind the port.
 */
export interface AuthIdentity {
  userId: string;
}

/**
 * Port for the auth provider, named by capability. Returns null for a missing,
 * invalid or expired token; callers decide whether that's allowed.
 */
export interface AuthClient {
  verifySessionToken(token: string): Promise<AuthIdentity | null>;
}
