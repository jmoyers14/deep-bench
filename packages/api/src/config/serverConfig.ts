import { z } from "zod";
import { type Env, parseConfig } from "./parseConfig.ts";

export interface ServerConfig {
  port: number;
  webUrl: string;
}

export const SERVER_CONFIG_TOKEN = "ServerConfig";

const schema = z.object({
  port: z.coerce.number().int().positive().default(3000),
  webUrl: z.url().default("http://localhost:5173"),
});

export const loadServerConfig = (env: Env = process.env): ServerConfig =>
  parseConfig("server", schema, {
    port: env.PORT,
    webUrl: env.WEB_URL,
  });
