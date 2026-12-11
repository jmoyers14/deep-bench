import { createHmac } from "node:crypto";

/** HMAC-SHA256 of the raw body with the team's webhook secret, hex-encoded. */
export const buildSmsSignature = (rawBody: string, secret: string): string =>
  createHmac("sha256", secret).update(rawBody).digest("hex");
