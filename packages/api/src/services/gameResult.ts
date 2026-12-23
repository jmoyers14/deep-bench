import type {
  GameResultReading,
  ReadScore,
} from "../classification/Classification.ts";
import type {
  Game,
  GameScoreline,
} from "../data-access/repositories/GameRepository/GameRepository.ts";

// Far above any real hockey score; it only stops a typo or a misread number.
export const MAX_SCORE = 99;

/** A result can count from puck drop, not before. */
export const hasStarted = (game: Game, now: Date): boolean =>
  game.startsAt <= now;

/**
 * Whether the outcome and scores agree: a win has the higher score, a loss the
 * lower, a tie equal ones. No score at all agrees with any outcome.
 */
export const doesAddUp = ({
  outcome,
  ourScore,
  theirScore,
}: GameScoreline): boolean => {
  if (ourScore === null || theirScore === null) {
    return ourScore === theirScore; // one score alone says nothing
  }
  if (!isScore(ourScore) || !isScore(theirScore)) {
    return false;
  }
  if (outcome === "tie") {
    return ourScore === theirScore;
  }
  return outcome === "win" ? ourScore > theirScore : ourScore < theirScore;
};

/** The part of a result text's reading that says how the game ended. */
export type ResultClaim = Pick<GameResultReading, "result" | "score">;

/**
 * The result a text gives, from our side: the winner gets the higher number,
 * whichever order they were written in, and level numbers are a tie even when
 * the text doesn't say so. Null when the text doesn't say who won, or
 * contradicts itself (a win at 4-4).
 */
export const scorelineFrom = ({
  result,
  score,
}: ResultClaim): GameScoreline | null => {
  const isLevel = score !== null && score.first === score.second;
  const outcome = result ?? (isLevel ? "tie" : null);
  if (outcome === null) {
    return null;
  }
  if (score === null) {
    return { outcome, ourScore: null, theirScore: null };
  }
  const higher = Math.max(score.first, score.second);
  const lower = Math.min(score.first, score.second);
  const scoreline =
    outcome === "loss"
      ? { outcome, ourScore: lower, theirScore: higher }
      : { outcome, ourScore: higher, theirScore: lower };
  return doesAddUp(scoreline) ? scoreline : null;
};

/** Whether a text says nothing the saved result doesn't: "we won" over a saved 5-3 win. */
export const isRepeatOf = (
  saved: GameScoreline,
  { result, score }: ResultClaim,
): boolean => {
  if (result === null && score === null) {
    return false;
  }
  const isSameOutcome = result === null || result === saved.outcome;
  return isSameOutcome && (score === null || hasSameNumbers(saved, score));
};

/** Whether the saved score is these two numbers, in either order. */
export const hasSameNumbers = (
  { ourScore, theirScore }: GameScoreline,
  { first, second }: ReadScore,
): boolean =>
  (ourScore === first && theirScore === second) ||
  (ourScore === second && theirScore === first);

export const isSameScoreline = (a: GameScoreline, b: GameScoreline): boolean =>
  a.outcome === b.outcome &&
  a.ourScore === b.ourScore &&
  a.theirScore === b.theirScore;

const isScore = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= MAX_SCORE;
