import type { GameDraft } from "../GameService/GameService.ts";

/** Why a row of the paste won't become a game. */
export type SkipReason =
  | "bye"
  | "not_a_game"
  | "missing_opponent"
  | "unreadable_date"
  | "unreadable_time"
  | "already_scheduled"
  | "listed_twice";

export interface SkippedRow {
  /** The row as written in the paste. */
  line: string;
  reason: SkipReason;
}

export type ImportedGame = Required<GameDraft>;

export interface ImportPreview {
  /** The team's games found in the paste, in paste order, not yet saved. */
  games: ImportedGame[];
  /** The team's rows, and notes, that won't be added, with why. */
  skipped: SkippedRow[];
  /** Rows about other teams only: counted, not listed. */
  otherTeamsRowCount: number;
  /** Every other team named, so a captain whose name didn't match can see why. */
  otherTeamNames: string[];
}

/**
 * Turns a pasted league schedule into the team's games. The model reads the
 * rows; code decides dates, which games are ours, and what to skip.
 */
export interface ScheduleImportService {
  /** Reads the paste and returns what would be added. Saves nothing. */
  preview(teamId: string, pastedText: string): Promise<ImportPreview>;
}
