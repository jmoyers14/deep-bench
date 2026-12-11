import { z, type ZodType } from "zod";

export type Env = Record<string, string | undefined>;

/** A config slice failed validation; the message names every offending field. */
export class ConfigError extends Error {
  constructor(label: string, details: string) {
    super(`invalid ${label} configuration:\n${details}`);
    this.name = "ConfigError";
  }
}

/**
 * Parses one config slice from raw env. Throws rather than exiting (Zenvend
 * exits) so a test can assert the rejection; the server entry turns it into a
 * fatal log line and a non-zero exit.
 */
export const parseConfig = <S extends ZodType>(
  label: string,
  schema: S,
  raw: unknown,
): z.infer<S> => {
  const result = schema.safeParse(raw);
  if (!result.success) {
    throw new ConfigError(label, z.prettifyError(result.error));
  }
  return result.data;
};
