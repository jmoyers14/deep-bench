import type { GameResultReading } from "../classification/Classification.ts";
import type {
  Game,
  GameResult,
} from "../data-access/repositories/GameRepository/GameRepository.ts";
import type { Message } from "../data-access/repositories/MessageRepository/MessageRepository.ts";
import { hasSameNumbers, scorelineFrom } from "./gameResult.ts";

/** Why code parked a message for the captain instead of applying it. */
export type ReviewReason =
  | "unknown_sender"
  | "unreadable"
  | "question"
  | "sub_offer"
  | "opponent_out"
  | "unknown_opponent"
  | "hedged"
  | "no_game"
  /** A score with no winner: "5-3 final". */
  | "result_no_winner"
  /** Differs from the result already saved. */
  | "result_conflict"
  /** No game already played that it could be about. */
  | "result_no_game"
  /** Says two things, contradicts itself, or gives neither outcome nor score. */
  | "result_unclear";

/**
 * The reason a review-outcome message is in the queue, read from what code
 * stored and the team's schedule.
 */
export const reviewReasonFor = (
  message: Message,
  schedule: Game[],
): ReviewReason => {
  if (message.playerId === null) {
    return "unknown_sender";
  }
  const { classification } = message;
  if (!classification) {
    return "unreadable";
  }
  switch (classification.intent) {
    case "question":
    case "sub_offer":
      return classification.intent;
    case "opponent_out":
      return message.opponent ? "opponent_out" : "unknown_opponent";
    case "game_result": {
      const game = schedule.find(({ id }) => id === message.gameId);
      return game
        ? resultReasonFor(classification, game.result)
        : "result_no_game";
    }
    default:
      // A clear availability message is only reviewed when no game could be resolved.
      return classification.certainty === "ambiguous" ? "hedged" : "no_game";
  }
};

const resultReasonFor = (
  reading: GameResultReading,
  saved: GameResult | null,
): ReviewReason => {
  if (reading.certainty === "ambiguous") {
    return "result_unclear";
  }
  if (scorelineFrom(reading)) {
    return "result_conflict"; // clear and complete: only a saved result stops it
  }
  const { result, score } = reading;
  if (result !== null || score === null) {
    return "result_unclear";
  }
  const isSavedDifferently =
    saved !== null && saved.ourScore !== null && !hasSameNumbers(saved, score);
  return isSavedDifferently ? "result_conflict" : "result_no_winner";
};
