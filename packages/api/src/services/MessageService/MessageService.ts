import type { Reading } from "../../classification/Classification.ts";
import type { GameScoreline } from "../../data-access/repositories/GameRepository/GameRepository.ts";

/** One webhook call, exactly as it arrived. */
export interface SmsDelivery {
  teamId: string;
  /** The body as received: the signature covers these bytes. */
  rawBody: string;
  /** The X-DeepBench-Signature header, or null when missing. */
  signature: string | null;
}

/** What the captain decided a review item meant. */
export type ReviewResolution =
  | {
      decision: "in" | "out";
      /**
       * The game it applies to, when the captain picks a different one than the
       * message's (the model may not have named one, and the 7-day default can
       * be the wrong game). Defaults to the message's game.
       */
      gameId?: string;
    }
  /** Out for every upcoming game vs the team an opponent_out text named. */
  | { decision: "out_for_opponent" }
  /** How a played game ended, for a game_result text. */
  | { decision: "result"; gameId: string; result: GameScoreline }
  | { decision: "dismiss" };

/** What resolving a review item changed. */
export interface ReviewOutcome {
  /**
   * False when a status said later was kept for any game the decision covers,
   * and for "dismiss", which applies none.
   */
  isApplied: boolean;
  /** How many games the decision changed: their availability, or a result. */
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
  reading: Reading | null;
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
   * the message's opponent; "result" saves how the chosen game ended, over any
   * result already there, quoting the text only if it said exactly that;
   * "dismiss" only clears it. A game_result text takes only "result" or
   * "dismiss", and no other text takes "result". The item leaves the
   * queue either way; `isApplied` is false when a status said later was kept,
   * so the captain can be told. NOT_FOUND for another team's message.
   */
  resolve(
    teamId: string,
    messageId: string,
    resolution: ReviewResolution,
  ): Promise<ReviewOutcome>;
}
