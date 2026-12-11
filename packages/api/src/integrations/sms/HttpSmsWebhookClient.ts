import { inject, injectable } from "tsyringe";
import {
  SERVER_CONFIG_TOKEN,
  type ServerConfig,
} from "../../config/serverConfig.ts";
import { WEBHOOK_SIGNATURE_HEADER } from "../../services/webhookSignature.ts";
import type {
  SignedSmsDelivery,
  SmsWebhookClient,
} from "./SmsWebhookClient.ts";

/**
 * Delivers over real HTTP to this API's own public webhook, so a demo text
 * crosses the same signature check, routing and handler as a provider's.
 */
@injectable()
export class HttpSmsWebhookClient implements SmsWebhookClient {
  constructor(
    @inject(SERVER_CONFIG_TOKEN)
    private readonly config: ServerConfig,
  ) {}

  async deliver(teamId: string, delivery: SignedSmsDelivery): Promise<void> {
    const url = `${this.config.apiUrl}/webhooks/sms/${teamId}`;
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        [WEBHOOK_SIGNATURE_HEADER]: delivery.signature,
      },
      body: delivery.rawBody,
    });
    if (!response.ok) {
      throw new Error(
        `SMS webhook answered ${response.status}: ${await response.text()}`,
      );
    }
  }
}
