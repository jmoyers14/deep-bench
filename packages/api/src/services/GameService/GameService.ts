import type { ReadScore } from "../../classification/Classification.ts";
import type { AvailabilityStatus } from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type {
  Game,
  GameOutcome,
  GameScoreline,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type { Player } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type { CalendarDate, WallTime } from "../../time/zonedTime.ts";
import type { ResultClaim } from "../gameResult.ts";
import type { ReviewReason } from "../reviewReason.ts";

export type { Game, GameOutcome, GameScoreline, ReviewReason };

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

/** A message waiting for the captain in the team's Needs review list. */
export interface ReviewItem {
  messageId: string;
  /**
   * The game the captain is offered first: the one code resolved the text to,
   * or the next game when it has none. Null when there's no game to play, and
   * for an opponent_out text, which is about a team rather than one game. For
   * a result, the started game it was resolved to, or null when none matched.
   */
  suggestedGameId: string | null;
  /** Null for a number that isn't on the roster. */
  playerId: string | null;
  senderName: string | null;
  from: string;
  body: string;
  reason: ReviewReason;
  /** For an opponent_out text: the team the player won't play, if it's on the schedule. */
  opponent: string | null;
  /**
   * What a result text said, its two numbers in the order written. Non-null
   * exactly when the text was read as a game result; the item is then resolved
   * with a result or dismissed, never as in or out.
   */
  resultReading: {
    outcome: GameOutcome | null;
    score: ReadScore | null;
  } | null;
  /** How many games still to play vs `opponent`: what "Out for all N games" covers. */
  opponentGameCount: number;
  receivedAt: Date;
}

export interface GameCounts {
  skatersIn: number;
  goaliesIn: number;
  out: number;
  noResponse: number;
}

export interface GameDashboard {
  game: Game;
  readiness: Readiness;
  counts: GameCounts;
  /** In, maybe, out, then no response; the goalie first in each group. */
  players: PlayerAvailability[];
}

/** Where a saved result came from: a teammate's text, or the captain. */
export type ResultEvidence =
  | {
      source: "sms";
      body: string;
      /** Null when the sender has since left the roster. */
      senderName: string | null;
    }
  | { source: "manual" };

export interface PastGame {
  game: Game;
  /** Null while nobody has said how it went. */
  result: (GameScoreline & { evidence: ResultEvidence }) | null;
}

export interface TeamRecord {
  wins: number;
  losses: number;
  ties: number;
}

export interface Dashboard {
  /**
   * Everything waiting on the captain, oldest first, in one list above the
   * games: the captain decides what each text meant and which game it's for.
   */
  reviewItems: ReviewItem[];
  /** Each game still to play, soonest first. */
  games: GameDashboard[];
  /** Computed from the games each time, never stored. */
  record: TeamRecord;
  /**
   * Most recent first: every game with a result, and any still waiting for one
   * an hour past puck drop. A game is in `games` or here, never both.
   */
  pastGames: PastGame[];
}

/**
 * The result the captain is saving for a played game. "sms" only when a text
 * said exactly this, so a teammate is never quoted for something they didn't say.
 */
export type ResultChange = GameScoreline & { gameId: string } & (
    { source: "manual" } | { source: "sms"; messageId: string }
  );

/** What a teammate's text said about how a game ended. */
export interface TextResult extends ResultClaim {
  gameId: string;
  messageId: string;
}

/** What code did with it: "refused" leaves it for the captain. */
export type TextResultOutcome = "saved" | "unchanged" | "refused";

/** The team's schedule and results. Every method takes `teamId` first. */
export interface GameService {
  list(teamId: string): Promise<Schedule>;
  create(teamId: string, draft: GameDraft): Promise<Game>;
  remove(teamId: string, gameId: string): Promise<void>;
  /** Adds the sample games the schedule is missing, dated relative to now. */
  loadSample(teamId: string): Promise<void>;
  /** Game day: the review list, each game still to play with who's in and why, and how the season went. */
  fetchDashboard(teamId: string): Promise<Dashboard>;
  /**
   * Saves the captain's word on a game that has started, replacing any result
   * already there. BAD_REQUEST before puck drop, or when the outcome and
   * scores disagree.
   */
  setResult(teamId: string, change: ResultChange): Promise<void>;
  /**
   * Saves what a text said about a game that has started, or fills in the
   * score of the same outcome. "unchanged" when it repeats what's saved;
   * "refused" when it differs from it, doesn't say who won, or contradicts
   * itself. A text never replaces a different result.
   */
  saveResultFromText(
    teamId: string,
    text: TextResult,
  ): Promise<TextResultOutcome>;
  clearResult(teamId: string, gameId: string): Promise<void>;
}
