import { z } from "zod";
import { isCalendarDate, isTimeZone } from "../time/zonedTime.ts";

export const objectId = () => z.string().regex(/^[a-f\d]{24}$/i, "Invalid id");

export const timeZone = () =>
  z.string().refine(isTimeZone, "Unknown time zone");

export const calendarDate = () =>
  z.string().refine(isCalendarDate, "Expected a date like 2026-12-14");

export const wallTime = () =>
  z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Expected a time like 20:05");

/**
 * A result's fields. Only their types: whether the outcome and scores agree is
 * the game service's rule.
 */
export const gameScoreline = () => ({
  outcome: z.enum(["win", "loss", "tie"]),
  ourScore: z.number().nullable(),
  theirScore: z.number().nullable(),
});
