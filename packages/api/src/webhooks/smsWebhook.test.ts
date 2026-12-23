import { describe, expect, test } from "bun:test";
import { WEBHOOK_SIGNATURE_HEADER } from "../integrations/sms/SmsWebhookClient.ts";
import { webhookSignatureFor } from "../services/webhookSignature.ts";
import { buildServices } from "../testing/buildServices.ts";
import { silentLogger } from "../testing/silentLogger.ts";
import { handleSmsWebhook } from "./smsWebhook.ts";

const setUp = async () => {
  const built = buildServices();
  const team = await built.repositories.teamRepository.create({
    ownerUserId: "captain_a",
    name: "District 5",
    timeZone: "America/Los_Angeles",
    webhookSecret: "secret-a",
  });
  const post = (body: string, signature: string | null) =>
    handleSmsWebhook(
      new Request(`http://api.test/webhooks/sms/${team.id}`, {
        method: "POST",
        headers: signature ? { [WEBHOOK_SIGNATURE_HEADER]: signature } : {},
        body,
      }),
      team.id,
      built.messageService,
      silentLogger,
    );
  return { ...built, post };
};

const BODY = JSON.stringify({
  From: "+17605550199",
  To: "+17605550100",
  Body: "hey",
  MessageSid: "SM1",
});

describe("POST /webhooks/sms/:teamId", () => {
  test("a bad or missing signature is a 401 and stores nothing", async () => {
    const { post, repositories } = await setUp();

    const wrong = await post(BODY, webhookSignatureFor("wrong", BODY));
    const missing = await post(BODY, null);

    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(repositories.messageRepository.messages).toEqual([]);
  });

  test("a signed delivery is a 200, and so is its repeat", async () => {
    const { post, repositories } = await setUp();
    const signature = webhookSignatureFor("secret-a", BODY);

    const first = await post(BODY, signature);
    const repeat = await post(BODY, signature);

    expect([first.status, repeat.status]).toEqual([200, 200]);
    expect(repositories.messageRepository.messages).toHaveLength(1);
  });

  test("an oversized body is a 413 even without a Content-Length", async () => {
    const { post, repositories } = await setUp();
    const body = JSON.stringify({
      From: "+17605550199",
      Body: "x".repeat(20_000),
      MessageSid: "SM-big",
    });

    const response = await post(body, webhookSignatureFor("secret-a", body));

    expect(response.status).toBe(413);
    expect(repositories.messageRepository.messages).toEqual([]);
  });

  test("a signed body that isn't a text message is a 400", async () => {
    const { post } = await setUp();
    const body = "not json";

    const response = await post(body, webhookSignatureFor("secret-a", body));

    expect(response.status).toBe(400);
  });
});
