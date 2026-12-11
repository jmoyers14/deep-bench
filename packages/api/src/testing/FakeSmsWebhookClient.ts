import type {
  SignedSmsDelivery,
  SmsWebhookClient,
} from "../integrations/sms/SmsWebhookClient.ts";
import type { SmsDelivery } from "../services/MessageService/MessageService.ts";

/**
 * Stands in for the HTTP hop to the webhook: records each delivery and hands
 * it to `receive`, the way the webhook edge passes it to the message service.
 */
export class FakeSmsWebhookClient implements SmsWebhookClient {
  readonly deliveries: (SignedSmsDelivery & { teamId: string })[] = [];

  constructor(
    private readonly receive: (delivery: SmsDelivery) => Promise<void>,
  ) {}

  async deliver(teamId: string, delivery: SignedSmsDelivery): Promise<void> {
    this.deliveries.push({ teamId, ...delivery });
    await this.receive({ teamId, ...delivery });
  }
}
