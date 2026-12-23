import type { GameResult, Outcome } from "../../trpc.ts";

// Stand-in for the shapes feat/game-results has yet to serve. Delete this file
// and infer them from AppRouter (trpc.ts) once they're there.

export interface ResultReading {
  outcome: Outcome | null;
  /** In the order the text wrote them, not ours first. */
  score: { first: number; second: number } | null;
}

export type ResultThreadTag =
  | { outcome: "result_saved"; result: GameResult; opponent: string | null }
  | { outcome: "result_unchanged"; opponent: string | null };
