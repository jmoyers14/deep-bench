import type { Position } from "./trpc.ts";

/** Display formatting. Game times always show on the team's wall clock, not the browser's. */

export const POSITION_LABELS: Record<Position, string> = {
  F: "Forward",
  D: "Defense",
  G: "Goalie",
};

export const TIME_ZONES = [
  { value: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { value: "America/Denver", label: "Mountain (Denver)" },
  { value: "America/Chicago", label: "Central (Chicago)" },
  { value: "America/New_York", label: "Eastern (New York)" },
];

/** Input limits, matching the API's Zod schemas so its raw rejection never shows. */
export const MAX_NAME_LENGTH = 80;
export const MAX_PHONE_LENGTH = 32;

export const DEFAULT_TIME_ZONE = "America/Los_Angeles";

/** The league's four start times, as the API's 24-hour wall time. */
export const GAME_SLOTS = [
  { value: "18:15", label: "6:15 PM" },
  { value: "19:10", label: "7:10 PM" },
  { value: "20:05", label: "8:05 PM" },
  { value: "21:00", label: "9:00 PM" },
];

export const DEFAULT_GAME_SLOT = "20:05";

/** "+17605550108" → "(760) 555-0108"; anything else as stored. */
export const formatPhone = (phone: string | null): string => {
  if (!phone) {
    return "—";
  }
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(phone);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : phone;
};

export const formatGameDate = (startsAt: string, timeZone: string): string =>
  new Date(startsAt).toLocaleDateString("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
  });

export const formatGameTime = (startsAt: string, timeZone: string): string =>
  new Date(startsAt).toLocaleTimeString("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });

/** A count with its noun, singular for one: "1 player", "8 games". */
export const countOf = (count: number, noun: string): string =>
  `${count} ${noun}${count === 1 ? "" : "s"}`;
