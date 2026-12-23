import type {
  Certainty,
  Intent,
  ReadResult,
  ReadStatus,
} from "../classification/Classification.ts";
import type { GameScoreline } from "../data-access/repositories/GameRepository/GameRepository.ts";
import type { Outcome } from "../data-access/repositories/MessageRepository/MessageRepository.ts";

/** What a text should come to; "any" where more than one reading is fine. */
export interface ExpectedResultReading {
  intent: Intent;
  /** The numbers as written, "5-3", or null. */
  score: string | null;
  result: ReadResult | null;
  status: ReadStatus | null;
  /** Counted from the next game (1): 0 is the last game played, -1 the one before. */
  gameNumber: number | null | "any";
  certainty: Certainty | "any";
  outcome: Outcome;
}

export interface ResultText {
  body: string;
  /** Already saved on the last game when the text arrives. */
  saved?: GameScoreline;
  expected: ExpectedResultReading;
}

const SAVED_WIN: GameScoreline = { outcome: "win", ourScore: 5, theirScore: 3 };

const gameResult = (
  result: ReadResult | null,
  score: string | null,
  outcome: Outcome,
  overrides: Partial<ExpectedResultReading> = {},
): ExpectedResultReading => ({
  intent: "game_result",
  result,
  score,
  status: null,
  gameNumber: null,
  certainty: "clear",
  outcome,
  ...overrides,
});

const other = (
  intent: Intent,
  outcome: Outcome,
  overrides: Partial<ExpectedResultReading> = {},
): ExpectedResultReading => ({
  intent,
  result: null,
  score: null,
  status: null,
  gameNumber: null,
  certainty: "clear",
  outcome,
  ...overrides,
});

/**
 * The eval's result texts, apart from "Play Monday's group chat": that chat is
 * about the next game, and its end state is documented. Each is sent to a fresh
 * sample team, so none depends on another. On that schedule the last game was
 * vs Sin Bin (no result yet) and the one before vs Wet Floor Signs (won 4-2);
 * game 2 is vs Sin Bin again.
 */
export const RESULT_TEXTS: ResultText[] = [
  { body: "won 5-3 boys", expected: gameResult("win", "5-3", "applied") },
  {
    body: "beat sin bin 4-2",
    expected: gameResult("win", "4-2", "applied", { gameNumber: 0 }),
  },
  { body: "tied 4-4", expected: gameResult("tie", "4-4", "applied") },
  { body: "we won!!", expected: gameResult("win", null, "applied") },
  {
    body: "what a game boys, great win",
    expected: gameResult("win", null, "applied"),
  },
  { body: "lost 5-3", expected: gameResult("loss", "5-3", "applied") },
  {
    body: "lost 3-5, we were awful",
    expected: gameResult("loss", "3-5", "applied"),
  },
  { body: "got smoked 7-1", expected: gameResult("loss", "7-1", "applied") },
  // Against what's already saved.
  {
    body: "won 5-3",
    saved: { outcome: "win", ourScore: null, theirScore: null },
    expected: gameResult("win", "5-3", "applied"),
  },
  {
    body: "we won",
    saved: SAVED_WIN,
    expected: gameResult("win", null, "ignored"),
  },
  {
    body: "5-3 final",
    saved: SAVED_WIN,
    expected: gameResult(null, "5-3", "ignored"),
  },
  {
    body: "won 4-2",
    saved: SAVED_WIN,
    expected: gameResult("win", "4-2", "review"),
  },
  {
    body: "beat the wet floor signs 4-2",
    expected: gameResult("win", "4-2", "ignored", { gameNumber: -1 }),
  },
  {
    body: "lost to wet floor signs 4-2",
    expected: gameResult("loss", "4-2", "review", { gameNumber: -1 }),
  },
  // For the captain.
  { body: "5-3 final", expected: gameResult(null, "5-3", "review") },
  {
    body: "won 5-3, and I'm out next week",
    expected: gameResult("win", "5-3", "review", {
      certainty: "ambiguous",
      gameNumber: "any",
    }),
  },
  {
    body: "won 4-4",
    expected: gameResult("win", "4-4", "review", { certainty: "any" }),
  },
  {
    // The Pylon Kings are only on the schedule ahead.
    body: "beat pylon kings 5-3",
    expected: gameResult("win", "5-3", "review", {
      certainty: "any",
      gameNumber: "any",
    }),
  },
  {
    body: "did we win last game?",
    expected: other("question", "review", { gameNumber: "any" }),
  },
  // Scores that aren't a result of ours.
  { body: "up 3-1 after two", expected: other("chatter", "ignored") },
  { body: "ducks won 4-2 last night", expected: other("chatter", "ignored") },
  {
    body: "pylon kings lost to biscuit bandits 6-1 lol",
    expected: other("chatter", "ignored", { gameNumber: "any" }),
  },
  {
    body: "calling it now, we win 5-3 monday",
    expected: other("chatter", "ignored", { gameNumber: "any" }),
  },
  // Availability, with a played game vs the same team on offer.
  {
    body: "in",
    expected: other("availability", "applied", { status: "in" }),
  },
  {
    body: "in for sin bin",
    expected: other("availability", "applied", { status: "in", gameNumber: 2 }),
  },
];
