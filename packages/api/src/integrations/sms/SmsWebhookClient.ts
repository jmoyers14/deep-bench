/** The header a signed SMS delivery carries its signature in. */
export const WEBHOOK_SIGNATURE_HEADER = "X-DeepBench-Signature";

/** A delivery as an SMS provider would send it: the exact body and its signature. */
export interface SignedSmsDelivery {
  rawBody: string;
  signature: string;
}

/**
 * Port for delivering a text to the team's SMS webhook, the way a provider
 * would. The demo phone uses it so its texts take the same path as real ones.
 */
export interface SmsWebhookClient {
  /** POSTs the delivery to the team's webhook. Throws unless it answers 2xx. */
  deliver(teamId: string, delivery: SignedSmsDelivery): Promise<void>;
}
