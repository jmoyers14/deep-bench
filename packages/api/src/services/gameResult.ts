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

const isScore = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= MAX_SCORE;
