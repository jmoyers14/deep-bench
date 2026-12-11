import { z } from "zod";

/**
 * One row of a pasted league schedule, as the model read it. Every field is
 * copied as written: the model never converts a date or decides which team is
 * ours. Code does both (ScheduleImportService).
 */
export const scheduleRowSchema = z.object({
  line: z
    .string()
    .describe("The row as it appears in the paste, on one line, trimmed."),
  kind: z
    .enum(["game", "bye", "other"])
    .describe(
      "game: a scheduled or played game between two teams. bye: a team is off that week. other: anything else worth noting (a rainout, cancellation or reschedule note).",
    ),
  date: z
    .string()
    .nullable()
    .describe("The date exactly as written, e.g. 'Mon 9/14'. Null if none."),
  time: z
    .string()
    .nullable()
    .describe(
      "The start time exactly as written, e.g. '7:10 PM'. Null if none.",
    ),
  homeTeam: z
    .string()
    .nullable()
    .describe(
      "The first team named, as written. For a bye, the team that is off.",
    ),
  awayTeam: z
    .string()
    .nullable()
    .describe("The second team named, as written. Null for a bye or a note."),
  rink: z
    .string()
    .nullable()
    .describe("The rink or location as written. Null if none."),
});

export const scheduleExtractionSchema = z.object({
  rows: z.array(scheduleRowSchema),
});

export type ScheduleRow = z.infer<typeof scheduleRowSchema>;

/**
 * Port for the language model, named by capability. The adapter is the only
 * file that imports a vendor SDK. Methods throw when the model's answer can't
 * be used (refusal, truncation, invalid output); callers decide how to recover.
 */
export interface LlmClient {
  /** Reads a pasted league schedule into rows, in the order they appear. */
  extractSchedule(pastedText: string): Promise<ScheduleRow[]>;
}
