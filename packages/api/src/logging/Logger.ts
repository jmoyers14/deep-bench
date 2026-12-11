/**
 * The app's logging port. pino implements it (pinoLogger.ts) but stays
 * server-only: this interface is what rides on the tRPC Context, so the web
 * client's type graph never reaches pino.
 */
export interface LogFn {
  (message: string): void;
  (bindings: Record<string, unknown>, message: string): void;
}

export interface Logger {
  debug: LogFn;
  info: LogFn;
  warn: LogFn;
  error: LogFn;
  fatal: LogFn;
  child(bindings: Record<string, unknown>): Logger;
}

export const LOGGER_TOKEN = "Logger";
