import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { inject, injectable } from "tsyringe";
import { LOGGER_TOKEN, type Logger } from "../../logging/Logger.ts";
import {
  ANTHROPIC_CONFIG_TOKEN,
  type AnthropicConfig,
} from "./anthropicConfig.ts";
import type {
  LlmClient,
  MessageClassification,
  MessageClassificationRequest,
} from "./LlmClient.ts";
import {
  buildMessageClassificationPrompt,
  buildMessageReadingSchema,
  MESSAGE_CLASSIFICATION_SYSTEM_PROMPT,
} from "./messageClassificationPrompt.ts";

// One call per inbound text: the fast, cheap model at low effort reads a
// one-line message well, and the certainty rule sends anything unclear to a
// person anyway.
const CLASSIFIER_MODEL = "claude-haiku-5-5";
// The answer is six short fields.
const CLASSIFIER_MAX_TOKENS = 1_024;

/**
 * Anthropic adapter for the LlmClient port: the only file that imports the
 * Anthropic SDK.
 */
@injectable()
export class AnthropicClient implements LlmClient {
  private readonly anthropic: Anthropic;

  constructor(
    @inject(ANTHROPIC_CONFIG_TOKEN)
    config: AnthropicConfig,
    @inject(LOGGER_TOKEN)
    private readonly logger: Logger,
  ) {
    this.anthropic = new Anthropic({ apiKey: config.apiKey });
  }

  async classifyMessage(
    request: MessageClassificationRequest,
  ): Promise<MessageClassification> {
    const startedAt = Date.now();
    const response = await this.parseMessage(request);
    if (response.stop_reason !== "end_turn") {
      throw new Error(
        `Message classification stopped early: ${response.stop_reason}`,
      );
    }
    const reading = response.parsed_output;
    if (!reading) {
      throw new Error("Message classification returned no output.");
    }
    const classification: MessageClassification = {
      intent: reading.intent,
      gameId: reading.gameId,
      opponent: reading.opponent,
      status: reading.status,
      certainty: reading.certainty,
      evidence: reading.evidence,
      model: response.model,
      inputTokens: response.usage.input_tokens,
      outputTokens: response.usage.output_tokens,
      latencyMs: Date.now() - startedAt,
    };
    this.logger.info(
      {
        model: classification.model,
        inputTokens: classification.inputTokens,
        outputTokens: classification.outputTokens,
        latencyMs: classification.latencyMs,
      },
      "classified message",
    );
    return classification;
  }

  private parseMessage(request: MessageClassificationRequest) {
    const schema = buildMessageReadingSchema({
      gameIds: request.games.map((game) => game.id),
      opponents: request.opponents,
    });
    // parse() validates the output before returning, so an invalid answer
    // throws here; the caller still checks stop_reason.
    return this.anthropic.messages.parse({
      model: CLASSIFIER_MODEL,
      max_tokens: CLASSIFIER_MAX_TOKENS,
      system: MESSAGE_CLASSIFICATION_SYSTEM_PROMPT,
      messages: [
        { role: "user", content: buildMessageClassificationPrompt(request) },
      ],
      output_config: {
        effort: "low",
        format: zodOutputFormat(schema),
      },
    });
  }
}
