import { z } from "zod";
import { type Env, parseConfig } from "../../config/parseConfig.ts";

export interface ClerkConfig {
  secretKey: string;
}

export const CLERK_CONFIG_TOKEN = "ClerkConfig";

const schema = z.object({
  secretKey: z.string().min(1),
});

export const loadClerkConfig = (env: Env = process.env): ClerkConfig =>
  parseConfig("Clerk", schema, {
    secretKey: env.CLERK_SECRET_KEY,
  });
