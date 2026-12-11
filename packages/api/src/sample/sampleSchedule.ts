import type { GameRecord } from "../data-access/repositories/GameRepository/GameRepository.ts";
import {
  addDays,
  calendarDateIn,
  instantAt,
  weekdayOf,
} from "../time/zonedTime.ts";

const MONDAY = 1;
const FIRST_GAME_TIME = "20:05";
const RINK = "Escondido Sports Center — East Rink";

// From docs/sample-data.md: weekly Mondays with a bye after game 4, start
// times rotating through the league's slots, game 1 always at 8:05 PM.
const SAMPLE_GAMES = [
  { daysAfterFirst: 0, time: "20:05", opponent: "Pylon Kings" },
  { daysAfterFirst: 7, time: "18:15", opponent: "Sin Bin" },
  { daysAfterFirst: 14, time: "21:00", opponent: "Five Hole Society" },
  { daysAfterFirst: 21, time: "19:10", opponent: "Biscuit Bandits" },
  { daysAfterFirst: 35, time: "20:05", opponent: "Wet Floor Signs" },
  { daysAfterFirst: 42, time: "18:15", opponent: "Pylon Kings" },
  { daysAfterFirst: 49, time: "21:00", opponent: "Sin Bin" },
  { daysAfterFirst: 56, time: "19:10", opponent: "Five Hole Society" },
];

/**
 * The sample season relative to `now`, so the demo always has upcoming games:
 * game 1 is the soonest Monday whose 8:05 PM start is still ahead.
 */
export const buildSampleSchedule = (
  now: Date,
  timeZone: string,
): GameRecord[] => {
  const firstGameDate = firstGameDateAfter(now, timeZone);
  return SAMPLE_GAMES.map(({ daysAfterFirst, time, opponent }) => ({
    startsAt: instantAt(addDays(firstGameDate, daysAfterFirst), time, timeZone),
    opponent,
    rink: RINK,
  }));
};

const firstGameDateAfter = (now: Date, timeZone: string) => {
  const today = calendarDateIn(now, timeZone);
  const thisMonday = addDays(today, (MONDAY - weekdayOf(today) + 7) % 7);
  const startsAt = instantAt(thisMonday, FIRST_GAME_TIME, timeZone);
  return startsAt > now ? thisMonday : addDays(thisMonday, 7);
};
