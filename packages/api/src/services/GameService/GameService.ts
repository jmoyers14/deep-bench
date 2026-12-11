import type { Game } from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type { CalendarDate, WallTime } from "../../time/zonedTime.ts";

export type { Game };

export interface GameDraft {
  /** The date and start time on the team's wall clock. */
  date: CalendarDate;
  time: WallTime;
  opponent: string;
  /** Empty when not given. */
  rink?: string;
}

export interface Schedule {
  /** Soonest first, past games included. */
  games: Game[];
  /** Every sample game is on the schedule, so "Load sample schedule" has nothing to add. */
  isSampleLoaded: boolean;
}

/** The team's schedule. Every method takes `teamId` first. */
export interface GameService {
  list(teamId: string): Promise<Schedule>;
  create(teamId: string, draft: GameDraft): Promise<Game>;
  /**
   * Adds the games an import confirmed, skipping any whose start time is
   * already taken. Returns the games added.
   */
  createMany(teamId: string, drafts: GameDraft[]): Promise<Game[]>;
  remove(teamId: string, gameId: string): Promise<void>;
  /** Adds the sample games the schedule is missing, dated relative to now. */
  loadSample(teamId: string): Promise<void>;
}
