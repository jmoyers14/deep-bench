/**
 * What a text means, as the model read it. Shared by the model port and the
 * message store, which both hold the same reading in a flat shape of their own
 * (the model's output, the Mongo document) and build this one from it.
 */
export type ReadStatus = "in" | "out" | "maybe";
export type Certainty = "clear" | "ambiguous";

interface BaseReading {
  /** One of the games offered to the model, or null when the text names none. */
  gameId: string | null;
  certainty: Certainty;
  /** The words of the message the reading rests on. */
  evidence: string;
}

/** Whether the sender can play. */
export interface AvailabilityReading extends BaseReading {
  intent: "availability";
  /** Null when the model gave none, which code sends to review. */
  status: ReadStatus | null;
}

/** The sender won't play a named team at all. */
export interface OpponentOutReading extends BaseReading {
  intent: "opponent_out";
  /** One of the team's opponents offered to the model, or null when it named none of them. */
  opponent: string | null;
}

/** How a game ended. */
export type ReadResult = "win" | "loss" | "tie";

/**
 * The two numbers of a score in the order written. Which one is ours is not
 * the model's to say: people write "lost 5-3" and "lost 3-5" for the same game.
 */
export interface ReadScore {
  first: number;
  second: number;
}

/** How a game the team played ended. */
export interface GameResultReading extends BaseReading {
  intent: "game_result";
  /** Null when the text doesn't say who won ("5-3 final"). */
  result: ReadResult | null;
  score: ReadScore | null;
}

/** Texts whose intent is all code needs. */
export interface OtherReading extends BaseReading {
  intent: "sub_offer" | "question" | "chatter";
}

export type Reading =
  AvailabilityReading | OpponentOutReading | GameResultReading | OtherReading;
export type Intent = Reading["intent"];

/** The model call behind a reading, and what it cost. */
export interface ReadingCost {
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export type Classification = Reading & ReadingCost;

/** Every intent's fields side by side, null where they don't apply. */
export interface FlatReading extends BaseReading {
  intent: Intent;
  status: ReadStatus | null;
  opponent: string | null;
  result: ReadResult | null;
  score: ReadScore | null;
}

/** The reading for a flat one's intent, without the fields that don't belong to it. */
export const readingFrom = ({
  intent,
  gameId,
  certainty,
  evidence,
  status,
  opponent,
  result,
  score,
}: FlatReading): Reading => {
  const base = { gameId, certainty, evidence };
  switch (intent) {
    case "availability":
      return { ...base, intent, status };
    case "opponent_out":
      return { ...base, intent, opponent };
    case "game_result":
      return { ...base, intent, result, score };
    case "sub_offer":
    case "question":
    case "chatter":
      return { ...base, intent };
  }
};
