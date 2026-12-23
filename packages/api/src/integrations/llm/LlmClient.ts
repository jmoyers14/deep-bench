import type { Classification } from "../../classification/Classification.ts";

/** A game the model may refer to, by id, with a label it can read. */
export interface OfferedGame {
  id: string;
  /** Date, time and opponent on the team's wall clock, e.g. "Mon, Dec 14, 2026 at 8:05 PM vs Pylon Kings". */
  label: string;
  /** It has started: a result can be about it, availability can't. */
  isPlayed: boolean;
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

/**
 * Port for the language model, named by capability. The adapter is the only
 * file that imports a vendor SDK. Methods throw when the model's answer can't
 * be used (refusal, truncation, invalid output); callers decide how to recover.
 */
export interface LlmClient {
  /** Reads one teammate's text: its intent, what it says, which offered game, how clearly. */
  classifyMessage(
    request: MessageClassificationRequest,
  ): Promise<Classification>;
}
