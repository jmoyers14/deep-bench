import type { Message } from "../data-access/repositories/MessageRepository/MessageRepository.ts";

/** Why code parked a message for the captain instead of applying it. */
export type ReviewReason =
  | "unknown_sender"
  | "unreadable"
  | "question"
  | "sub_offer"
  | "opponent_out"
  | "unknown_opponent"
  | "hedged"
  | "no_game";

/** The reason a review-outcome message is in the queue, read from what code stored. */
export const reviewReasonFor = (message: Message): ReviewReason => {
  if (message.playerId === null) {
    return "unknown_sender";
  }
  const { classification } = message;
  if (!classification) {
    return "unreadable";
  }
  if (classification.intent === "question") {
    return "question";
  }
  if (classification.intent === "sub_offer") {
    return "sub_offer";
  }
  if (classification.intent === "opponent_out") {
    return message.opponent ? "opponent_out" : "unknown_opponent";
  }
  if (classification.certainty === "ambiguous") {
    return "hedged";
  }
  // A clear availability message is only reviewed when no game could be resolved.
  return "no_game";
};
