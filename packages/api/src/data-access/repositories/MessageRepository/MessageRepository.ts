export type Intent =
  | "availability"
  | "opponent_out"
  | "sub_offer"
  | "question"
  | "chatter";
export type ReadStatus = "in" | "out" | "maybe";
export type Certainty = "clear" | "ambiguous";
export type Outcome = "applied" | "review" | "ignored";

/** The model's reading of a message, and what the call cost. */
export interface Classification {
  intent: Intent;
  /** One of the games offered to the model, or null. */
  gameId: string | null;
  /** One of the team's opponents offered to the model, or null. */
  opponent: string | null;
  status: ReadStatus | null;
  certainty: Certainty;
  evidence: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
}

export interface Message {
  id: string;
  teamId: string;
  /** Null when the number isn't on the roster. */
  playerId: string | null;
  /**
   * The game code resolved the message to: the one the model named, else the
   * next game within 7 days. Null for an unknown sender or when neither exists.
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
