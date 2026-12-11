import {
  type CalendarDate,
  isCalendarDate,
  type WallTime,
} from "./zonedTime.ts";

/**
 * Reads dates and times as league websites write them ("Mon 9/14",
 * "Monday, December 7, 2026", "7:10 PM"). Returns null rather than guessing
 * when the text doesn't match a known shape.
 */

const MONTHS = [
  "jan",
  "feb",
  "mar",
  "apr",
  "may",
  "jun",
  "jul",
  "aug",
  "sep",
  "oct",
  "nov",
  "dec",
];

const MS_PER_DAY = 86_400_000;

const pad = (value: number) => String(value).padStart(2, "0");

const WEEKDAY_PREFIX =
  /^(?:sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)[a-z]*\.?,?\s+/i;

interface DateParts {
  month: number;
  day: number;
  year: number | null;
}

const fullYear = (written: string): number =>
  written.length === 2 ? 2000 + Number(written) : Number(written);

const numericParts = (text: string): DateParts | null => {
  const match = /^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2}|\d{4}))?$/.exec(text);
  if (!match) {
    return null;
  }
  const [, month, day, year] = match;
  return {
    month: Number(month),
    day: Number(day),
    year: year ? fullYear(year) : null,
  };
};

const monthNameParts = (text: string): DateParts | null => {
  const match =
    /^([a-z]+)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(\d{4}))?$/i.exec(text);
  if (!match) {
    return null;
  }
  const [, monthName, day, year] = match;
  const month = MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) + 1;
  if (month === 0) {
    return null;
  }
  return { month, day: Number(day), year: year ? Number(year) : null };
};

const isoParts = (text: string): DateParts | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!match) {
    return null;
  }
  const [, year, month, day] = match;
  return { month: Number(month), day: Number(day), year: Number(year) };
};

const dateOf = (year: number, { month, day }: DateParts): CalendarDate =>
  `${year}-${pad(month)}-${pad(day)}`;

const daysBetween = (a: CalendarDate, b: CalendarDate): number =>
  Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) /
  MS_PER_DAY;

// A schedule rarely prints the year. Of last year, this year and next year,
// the right one is the one that puts the date closest to today, so a fall
// season's "1/4" lands in January after this December.
const closestYear = (parts: DateParts, today: CalendarDate): number | null => {
  const thisYear = Number(today.slice(0, 4));
  const candidates = [thisYear - 1, thisYear, thisYear + 1].filter((year) =>
    isCalendarDate(dateOf(year, parts)),
  );
  if (candidates.length === 0) {
    return null;
  }
  return candidates.reduce((best, year) =>
    daysBetween(dateOf(year, parts), today) <
    daysBetween(dateOf(best, parts), today)
      ? year
      : best,
  );
};

/** The calendar date a written date means, inferring a missing year from `today`. */
export const calendarDateFromWritten = (
  written: string,
  today: CalendarDate,
): CalendarDate | null => {
  const text = written.trim().replace(WEEKDAY_PREFIX, "");
  const parts = numericParts(text) ?? monthNameParts(text) ?? isoParts(text);
  if (!parts) {
    return null;
  }
  const year = parts.year ?? closestYear(parts, today);
  if (year === null) {
    return null;
  }
  const date = dateOf(year, parts);
  return isCalendarDate(date) ? date : null;
};

/** The 24-hour wall time a written time means: "7:10 PM", "7pm", "19:10". */
export const wallTimeFromWritten = (written: string): WallTime | null => {
  const text = written.trim().toLowerCase();
  const twelveHour = /^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m?\.?$/.exec(text);
  if (twelveHour) {
    const [, hour, minute = "00", half] = twelveHour;
    const hourOnClock = Number(hour);
    if (hourOnClock < 1 || hourOnClock > 12 || Number(minute) > 59) {
      return null;
    }
    const hour24 = (hourOnClock % 12) + (half === "p" ? 12 : 0);
    return `${pad(hour24)}:${minute}`;
  }
  const twentyFourHour = /^(\d{1,2}):(\d{2})$/.exec(text);
  if (twentyFourHour) {
    const [, hour, minute] = twentyFourHour.map(Number);
    if (hour > 23 || minute > 59) {
      return null;
    }
    return `${pad(hour)}:${pad(minute)}`;
  }
  return null;
};
