import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { inject, injectable } from "tsyringe";
import { LOGGER_TOKEN, type Logger } from "../../logging/Logger.ts";
import {
  ANTHROPIC_CONFIG_TOKEN,
  type AnthropicConfig,
} from "./anthropicConfig.ts";
import {
  type LlmClient,
  type ScheduleRow,
  scheduleExtractionSchema,
} from "./LlmClient.ts";
import {
  buildScheduleExtractionMessage,
  SCHEDULE_EXTRACTION_SYSTEM_PROMPT,
} from "./scheduleExtractionPrompt.ts";

// Reading a schedule is transcription, not judgment: the fast, cheap model at
// low effort is enough.
const SCHEDULE_MODEL = "claude-haiku-5-5";
// A full season is around a hundred rows, each echoed back with its fields.
const SCHEDULE_MAX_TOKENS = 16_000;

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

  async extractSchedule(pastedText: string): Promise<ScheduleRow[]> {
    const startedAt = Date.now();
    const response = await this.parseSchedule(pastedText);
    if (response.stop_reason !== "end_turn") {
      throw new Error(
        `Schedule extraction stopped early: ${response.stop_reason}`,
      );
    }
    const extraction = response.parsed_output;
    if (!extraction) {
      throw new Error("Schedule extraction returned no output.");
    }
    this.logger.info(
      {
        model: response.model,
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        latencyMs: Date.now() - startedAt,
        rowCount: extraction.rows.length,
      },
      "extracted schedule",
    );
    return extraction.rows;
  }

  private parseSchedule(pastedText: string) {
    // parse() validates the output before returning, so a truncated or
    // invalid answer throws here; the caller still checks stop_reason.
    return this.anthropic.messages.parse({
      model: SCHEDULE_MODEL,
      max_tokens: SCHEDULE_MAX_TOKENS,
      system: SCHEDULE_EXTRACTION_SYSTEM_PROMPT,
      messages: [
        { role: "user", content: buildScheduleExtractionMessage(pastedText) },
      ],
      output_config: {
        effort: "low",
        format: zodOutputFormat(scheduleExtractionSchema),
      },
    });
  }
}
