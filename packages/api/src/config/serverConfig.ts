import { z } from "zod";
import { type Env, parseConfig } from "./parseConfig.ts";

export interface ServerConfig {
  port: number;
  webUrl: string;
  /** This API's own public origin; the demo phone posts to its webhook there. */
  apiUrl: string;
}

export const SERVER_CONFIG_TOKEN = "ServerConfig";

const schema = z.object({
  port: z.coerce.number().int().positive().default(3000),
  webUrl: z.url().default("http://localhost:5173"),
  apiUrl: z.url().optional(),
});

export const loadServerConfig = (env: Env = process.env): ServerConfig => {
  const config = parseConfig("server", schema, {
    port: env.PORT,
    webUrl: env.WEB_URL,
    apiUrl: env.API_URL,
  });
  return {
    ...config,
    apiUrl: config.apiUrl ?? `http://localhost:${config.port}`,
  };
};
