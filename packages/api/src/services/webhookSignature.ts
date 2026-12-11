import { createHmac, timingSafeEqual } from "node:crypto";

/** The header a signed SMS delivery carries. */
export const WEBHOOK_SIGNATURE_HEADER = "X-DeepBench-Signature";

/** HMAC-SHA256 of the raw body with the team's secret, as lowercase hex. */
export const webhookSignatureFor = (secret: string, rawBody: string): string =>
  createHmac("sha256", secret).update(rawBody).digest("hex");

/** Compared in constant time, so the check leaks nothing about the secret. */
export const isValidWebhookSignature = (
  secret: string,
  rawBody: string,
  signature: string,
): boolean => {
  const expected = Buffer.from(webhookSignatureFor(secret, rawBody));
  const given = Buffer.from(signature.trim().toLowerCase());
  return given.length === expected.length && timingSafeEqual(given, expected);
};
