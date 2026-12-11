import { z } from "zod";
import { type Env, parseConfig } from "../config/parseConfig.ts";

export interface DatabaseConfig {
  uri: string;
}

export const DATABASE_CONFIG_TOKEN = "DatabaseConfig";

const schema = z.object({
  uri: z.string().min(1),
});

export const loadDatabaseConfig = (env: Env = process.env): DatabaseConfig =>
  parseConfig("database", schema, {
    uri: env.MONGODB_URI,
  });
