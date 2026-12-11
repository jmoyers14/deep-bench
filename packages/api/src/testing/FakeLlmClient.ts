import type {
  LlmClient,
  MessageClassification,
  MessageClassificationRequest,
} from "../integrations/llm/LlmClient.ts";

export type Reading = Pick<
  MessageClassification,
  "intent" | "gameId" | "opponent" | "status" | "certainty" | "evidence"
>;

/**
 * Stands in for the model in service tests: answers with whatever `reply`
 * returns (a reading, a thrown error, or a promise the test settles later) and
 * records every request.
 */
export class FakeLlmClient implements LlmClient {
  readonly requests: MessageClassificationRequest[] = [];
  reply: (request: MessageClassificationRequest) => Reading | Promise<Reading> =
    () => ({
      intent: "chatter",
      gameId: null,
      opponent: null,
      status: null,
      certainty: "clear",
      evidence: "",
    });

  async classifyMessage(
    request: MessageClassificationRequest,
  ): Promise<MessageClassification> {
    this.requests.push(request);
    const reading = await this.reply(request);
    return {
      ...reading,
      model: "fake-model",
      inputTokens: 100,
      outputTokens: 20,
      latencyMs: 5,
    };
  }
}
