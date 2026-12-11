import pino from "pino";
import type { Logger } from "./Logger.ts";

const pinoOptions: pino.LoggerOptions = {
  level: process.env.LOG_LEVEL ?? "info",
  messageKey: "message",
  // Cloud Logging reads `severity`, not pino's numeric level.
  formatters: {
    level: (label) => ({ severity: label.toUpperCase() }),
  },
  serializers: { err: pino.stdSerializers.err },
  base: undefined,
};

// A thin adapter rather than a cast keeps the surface to exactly the Logger
// port and makes `child` return a Logger, not a pino type.
const adapt = (instance: pino.Logger): Logger => ({
  debug: instance.debug.bind(instance) as Logger["debug"],
  info: instance.info.bind(instance) as Logger["info"],
  warn: instance.warn.bind(instance) as Logger["warn"],
  error: instance.error.bind(instance) as Logger["error"],
  fatal: instance.fatal.bind(instance) as Logger["fatal"],
  child: (bindings) => adapt(instance.child(bindings)),
});

export const rootLogger: Logger = adapt(pino(pinoOptions));
