/**
 * Wall-clock math in a named time zone, with Intl only. The server, not the
 * browser, turns "Monday 8:05 PM" into an instant, in the team's time zone.
 */

/** A calendar date, "YYYY-MM-DD". */
export type CalendarDate = string;
/** A 24-hour wall time, "HH:MM". */
export type WallTime = string;

const MS_PER_MINUTE = 60_000;

// Building a formatter is the costly part of Intl, and the sample schedule
// needs about twenty lookups per request, so keep one per zone.
const formatters = new Map<string, Intl.DateTimeFormat>();

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  const cached = formatters.get(timeZone);
  if (cached) {
    return cached;
  }
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  formatters.set(timeZone, formatter);
  return formatter;
};

const partsIn = (instant: Date, timeZone: string) => {
  const parts = formatterFor(timeZone).formatToParts(instant);
  const valueOf = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value);
  return {
    year: valueOf("year"),
    month: valueOf("month"),
    day: valueOf("day"),
    hour: valueOf("hour"),
    minute: valueOf("minute"),
  };
};

/** Minutes the zone is ahead of UTC at that instant (negative west of UTC). */
const offsetMinutesAt = (instant: Date, timeZone: string): number => {
  const { year, month, day, hour, minute } = partsIn(instant, timeZone);
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const instantToMinute =
    Math.floor(instant.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE;
  return (wallAsUtc - instantToMinute) / MS_PER_MINUTE;
};

const pad = (value: number) => String(value).padStart(2, "0");

export const isTimeZone = (value: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** True for a real date ("2026-02-30" is not one). */
export const isCalendarDate = (value: string): boolean => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

/** The date it is in that zone at that instant. */
export const calendarDateIn = (
  instant: Date,
  timeZone: string,
): CalendarDate => {
  const { year, month, day } = partsIn(instant, timeZone);
  return `${year}-${pad(month)}-${pad(day)}`;
};

/** 0 = Sunday … 6 = Saturday. */
export const weekdayOf = (date: CalendarDate): number =>
  new Date(`${date}T00:00:00Z`).getUTCDay();

/** Calendar arithmetic, so adding 7 days across a DST change stays on the same wall time. */
export const addDays = (date: CalendarDate, days: number): CalendarDate => {
  const shifted = new Date(`${date}T00:00:00Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
};

/** The instant a wall-clock date and time happen in that zone. */
export const instantAt = (
  date: CalendarDate,
  time: WallTime,
  timeZone: string,
): Date => {
  const wallAsUtc = new Date(`${date}T${time}:00Z`);
  // The offset at the guess can differ from the offset at the answer near a DST
  // change, so correct once with the offset at the first answer.
  const firstGuess =
    wallAsUtc.getTime() - offsetMinutesAt(wallAsUtc, timeZone) * MS_PER_MINUTE;
  const offset = offsetMinutesAt(new Date(firstGuess), timeZone);
  return new Date(wallAsUtc.getTime() - offset * MS_PER_MINUTE);
};

/** The same wall-clock time `days` later in that zone, across a DST change too. */
export const daysLater = (
  instant: Date,
  days: number,
  timeZone: string,
): Date => {
  const { hour, minute } = partsIn(instant, timeZone);
  const date = addDays(calendarDateIn(instant, timeZone), days);
  return instantAt(date, `${pad(hour)}:${pad(minute)}`, timeZone);
};

const readableFormatters = new Map<string, Intl.DateTimeFormat>();

/** "Mon, Dec 14, 2026 at 8:05 PM": an instant as a person reads it on that zone's clock. */
export const readableDateTimeIn = (instant: Date, timeZone: string): string => {
  let formatter = readableFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
    readableFormatters.set(timeZone, formatter);
  }
  return formatter.format(instant);
};
