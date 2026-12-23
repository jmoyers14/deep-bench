import type {
  Certainty,
  Intent,
  ReadStatus,
} from "../../data-access/repositories/MessageRepository/MessageRepository.ts";

/** One webhook call, exactly as it arrived. */
export interface SmsDelivery {
  teamId: string;
  /** The body as received: the signature covers these bytes. */
  rawBody: string;
  /** The X-DeepBench-Signature header, or null when missing. */
  signature: string | null;
}

/**
 * "in" / "out" for one game; "out_for_opponent" marks the player out for every
 * upcoming game vs the team an opponent_out text named.
 */
export type ReviewDecision = "in" | "out" | "out_for_opponent" | "dismiss";

export interface ReviewResolution {
  decision: ReviewDecision;
  /**
   * The game "in" or "out" applies to (ignored by the other decisions), when the captain picks a different one
   * than the message's (the model may not have named one, and the 7-day
   * default can be the wrong game). Defaults to the message's game.
   */
  gameId?: string;
}

/** What resolving a review item changed. */
export interface ReviewOutcome {
  /**
   * False when a status said later was kept for any game the decision covers,
   * and for "dismiss", which applies none.
   */
  isApplied: boolean;
  /** How many games' availability the decision changed. */
  updatedGameCount: number;
}

/** A message waiting for the captain, with what the model read in it. */
export interface ReviewItem {
  messageId: string;
  from: string;
  body: string;
  receivedAt: Date;
  /** Null when the number isn't on the roster. */
  player: { id: string; name: string } | null;
  /** The game code resolved the message to, if any. */
  gameId: string | null;
  /** For opponent_out: the team the player won't play, if it's on the schedule. */
  opponent: string | null;
  /** Null for an unknown sender or a failed model call. */
  reading: {
    intent: Intent;
    status: ReadStatus | null;
    gameId: string | null;
    opponent: string | null;
    certainty: Certainty;
    evidence: string;
  } | null;
}

/** Inbound texts: the SMS pipeline and the review queue. */
export interface MessageService {
  /**
   * Verifies, stores, reads and acts on one delivery. Throws UNAUTHORIZED for
   * a bad signature and BAD_REQUEST for a malformed body; a repeated delivery
   * does nothing.
   */
  receive(delivery: SmsDelivery): Promise<void>;
  /** Unresolved messages waiting for the captain, oldest first. */
  listReviewQueue(teamId: string): Promise<ReviewItem[]>;
  /**
   * Clears a message from the review queue. "in" or "out" first applies that
   * status to the message's player, for the chosen game or else the
   * message's, as that message (so a newer text still wins);
   * "out_for_opponent" applies "out" the same way to every upcoming game vs
   * the message's opponent; "dismiss" only clears it. The item leaves the
   * queue either way; `isApplied` is false when a status said later was kept,
   * so the captain can be told. NOT_FOUND for another team's message.
   */
  resolve(
    teamId: string,
    messageId: string,
    resolution: ReviewResolution,
  ): Promise<ReviewOutcome>;
}
