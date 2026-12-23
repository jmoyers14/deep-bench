import type { Classification } from "../../../classification/Classification.ts";

export type { Classification };
export type Outcome = "applied" | "review" | "ignored";

export interface Message {
  id: string;
  teamId: string;
  /** Null when the number isn't on the roster. */
  playerId: string | null;
  /**
   * The game code resolved the message to: the one the model named, else the
   * next game within 7 days, or for a result the last one within 7 days. Null
   * for an unknown sender, when neither exists, or when the model named a game
   * the text can't be about (a result for one not started, availability for one
   * played).
   */
  gameId: string | null;
  /**
   * For a message declining to play a team (opponent_out): the opponent code
   * accepted from the model's reading. Null otherwise.
   */
  opponent: string | null;
  from: string;
  body: string;
  receivedAt: Date;
  providerMessageId: string;
  /** Null for an unknown sender or a failed model call. */
  classification: Classification | null;
  outcome: Outcome;
  /** When the captain cleared it from the review queue. */
  resolvedAt: Date | null;
}

export type MessageRecord = Omit<Message, "id" | "teamId">;

export type MessageChanges = Partial<
  Pick<
    Message,
    | "playerId"
    | "gameId"
    | "opponent"
    | "classification"
    | "outcome"
    | "resolvedAt"
  >
>;

/** Persistence for inbound texts. Every method takes `teamId` first and filters by it. */
export interface MessageRepository {
  /** Returns null when the team already has a message with that provider id. */
  createOnce(teamId: string, record: MessageRecord): Promise<Message | null>;
  findById(teamId: string, messageId: string): Promise<Message | null>;
  update(
    teamId: string,
    messageId: string,
    changes: MessageChanges,
  ): Promise<Message | null>;
  /** The player's messages received before `before`, newest first. */
  listRecentFromPlayer(
    teamId: string,
    playerId: string,
    options: { before: Date; limit: number },
  ): Promise<Message[]>;
  /** Unresolved messages with outcome review, oldest first. */
  listUnresolvedReview(teamId: string): Promise<Message[]>;
  /** Every message the team line received, oldest first. */
  listForTeam(teamId: string): Promise<Message[]>;
  removeAllForTeam(teamId: string): Promise<void>;
}
