/** A game the model may refer to, by id, with a label it can read. */
export interface OfferedGame {
  id: string;
  /** Date, time and opponent on the team's wall clock, e.g. "Mon, Dec 14, 2026 at 8:05 PM vs Pylon Kings". */
  label: string;
}

export interface EarlierMessage {
  /** On the team's wall clock, like `sentAt`. */
  sentAt: string;
  body: string;
}

/** One message to read, with the context code chose to give the model. */
export interface MessageClassificationRequest {
  body: string;
  /** When it was sent, written out on the team's wall clock. */
  sentAt: string;
  /** The only games the answer may name. */
  games: OfferedGame[];
  /** The team's distinct opponents across its schedule: the only teams the answer may name. */
  opponents: string[];
  /** The same player's previous few messages, oldest first. */
  earlierMessages: EarlierMessage[];
}

export type Intent =
  | "availability"
  | "opponent_out"
  | "sub_offer"
  | "question"
  | "chatter";
export type ReadStatus = "in" | "out" | "maybe";
export type Certainty = "clear" | "ambiguous";

/** What a message means, as the model read it, and what reading it cost. */
export interface MessageClassification {
  intent: Intent;
  /** One of the offered game ids, or null when the message names none. */
  gameId: string | null;
  /** For opponent_out: one of the offered opponents, or null when it names none of them. */
  opponent: string | null;
  status: ReadStatus | null;
  certainty: Certainty;
  /** The words of the message the reading rests on. */
  evidence: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

/**
 * Port for the language model, named by capability. The adapter is the only
 * file that imports a vendor SDK. Methods throw when the model's answer can't
 * be used (refusal, truncation, invalid output); callers decide how to recover.
 */
export interface LlmClient {
  /** Reads one teammate's text: intent, status, which offered game, how clearly. */
  classifyMessage(
    request: MessageClassificationRequest,
  ): Promise<MessageClassification>;
}
