import type { Game } from "../../trpc.ts";

// Stand-in for the shapes feat/game-results will serve. Delete this file and
// infer them from AppRouter (trpc.ts) once that branch is merged in.

export type Outcome = "win" | "loss" | "tie";

/** Scores are both set or both null: a win can be known before its score. */
export interface GameResult {
  outcome: Outcome;
  ourScore: number | null;
  theirScore: number | null;
}

export type ResultEvidence =
  | { source: "sms"; body: string; senderName: string | null }
  | { source: "manual" };

export type SavedResult = GameResult & { evidence: ResultEvidence };

export interface PastGame {
  game: Game;
  result: SavedResult | null;
}

export interface TeamRecord {
  wins: number;
  losses: number;
  ties: number;
}

export interface ResultReading {
  outcome: Outcome | null;
  /** In the order the text wrote them, not ours first. */
  score: { first: number; second: number } | null;
}

export type ResultThreadTag =
  | { outcome: "result_saved"; result: GameResult; opponent: string | null }
  | { outcome: "result_unchanged"; opponent: string | null };
