import type { AvailabilityStatus } from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type { Game } from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type { Player } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type { CalendarDate, WallTime } from "../../time/zonedTime.ts";
import type { ReviewReason } from "../reviewReason.ts";

export type { Game, ReviewReason };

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

/** No row for the player and game means they haven't answered. */
export type PlayerStatus = AvailabilityStatus | "no_response";

/**
 * Whether the team can play, by the rule in docs/sample-data.md: ready with a
 * goalie and 6+ skaters in, short with a goalie and 4–5. Below that it's
 * waiting while replies could still fix it, and can't play once they can't.
 */
export type Readiness =
  | { state: "no_replies" }
  | { state: "ready"; skatersIn: number }
  | { state: "short"; skatersIn: number; skatersNeeded: number }
  /** `hasGoalie`: a goalie is in. */
  | { state: "waiting"; skatersIn: number; hasGoalie: boolean }
  | {
      state: "cant_play";
      skatersIn: number;
      /** Every goalie has said out (or the roster has none). */
      isOutOfGoalies: boolean;
      /** Even if everyone still to answer says in, there'd be fewer than 4 skaters. */
      isOutOfSkaters: boolean;
    };

/** What set a player's status: a text (quoted), the captain, or Claude over MCP. */
export type Evidence =
  { source: "sms"; body: string } | { source: "manual" } | { source: "mcp" };

export interface PlayerAvailability {
  player: Pick<Player, "id" | "name" | "position">;
  status: PlayerStatus;
  /** Null when the player hasn't answered. */
  evidence: Evidence | null;
}

/** A message waiting for the captain in this game's Needs review list. */
export interface ReviewItem {
  messageId: string;
  /** Null for a number that isn't on the roster. */
  playerId: string | null;
  senderName: string | null;
  from: string;
  body: string;
  reason: ReviewReason;
  receivedAt: Date;
}

export interface GameCounts {
  skatersIn: number;
  goaliesIn: number;
  out: number;
  noResponse: number;
  toReview: number;
}

export interface GameDashboard {
  game: Game;
  readiness: Readiness;
  counts: GameCounts;
  /** In, maybe, out, then no response; the goalie first in each group. */
  players: PlayerAvailability[];
  reviewItems: ReviewItem[];
}

/** The team's schedule. Every method takes `teamId` first. */
export interface GameService {
  list(teamId: string): Promise<Schedule>;
  create(teamId: string, draft: GameDraft): Promise<Game>;
  remove(teamId: string, gameId: string): Promise<void>;
  /** Adds the sample games the schedule is missing, dated relative to now. */
  loadSample(teamId: string): Promise<void>;
  /** Game day: each game still to play, soonest first, with who's in and why. */
  fetchDashboard(teamId: string): Promise<GameDashboard[]>;
}
