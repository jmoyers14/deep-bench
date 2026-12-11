import { z } from "zod";
import { type Env, parseConfig } from "../../config/parseConfig.ts";

export interface AnthropicConfig {
  apiKey: string;
}

export const ANTHROPIC_CONFIG_TOKEN = "AnthropicConfig";

const schema = z.object({
  apiKey: z.string().min(1),
});

export const loadAnthropicConfig = (env: Env = process.env): AnthropicConfig =>
  parseConfig("Anthropic", schema, {
    apiKey: env.ANTHROPIC_API_KEY,
  });
