import pino from "pino";
import type { Logger } from "./Logger.ts";

export const rootLogger: Logger = pino({
  level: process.env.LOG_LEVEL ?? "info",
  messageKey: "message",
  // Cloud Logging reads `severity`, not pino's numeric level.
  formatters: {
    level: (label) => ({ severity: label.toUpperCase() }),
  },
  serializers: { err: pino.stdSerializers.err },
  base: undefined,
});
