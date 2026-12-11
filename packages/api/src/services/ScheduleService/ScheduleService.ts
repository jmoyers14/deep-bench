import type { Game } from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type { CalendarDate, WallTime } from "../../time/zonedTime.ts";

export type { Game };

export interface GameDraft {
  /** The date and start time on the team's wall clock. */
  date: CalendarDate;
  time: WallTime;
  opponent: string;
}

export interface Schedule {
  /** Soonest first, past games included. */
  games: Game[];
  /** Every sample game is on the schedule, so "Load sample schedule" has nothing to add. */
  isSampleLoaded: boolean;
}

/** The team's schedule. Every method takes `teamId` first. */
export interface ScheduleService {
  list(teamId: string): Promise<Schedule>;
  addGame(teamId: string, draft: GameDraft): Promise<Game>;
  removeGame(teamId: string, gameId: string): Promise<void>;
  /** Adds the sample games the schedule is missing, dated relative to now. */
  loadSample(teamId: string): Promise<void>;
}
