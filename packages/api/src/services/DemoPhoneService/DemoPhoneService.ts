import type { ReadStatus } from "../../data-access/repositories/MessageRepository/MessageRepository.ts";
import type { ReviewReason } from "../reviewReason.ts";

/** "Texting as" a number on no roster, rather than a player's id. */
export const UNKNOWN_SENDER = "unknown";

/** What the app did with a text: the tag under its bubble. */
export type ThreadTag =
  | { outcome: "applied"; status: ReadStatus | null; opponent: string | null }
  | {
      outcome: "review";
      reason: ReviewReason;
      /** The team an opponent_out text named, for "Out vs Sin Bin". */
      opponent: string | null;
      isResolved: boolean;
    }
  | { outcome: "superseded" }
  | { outcome: "ignored" };

export interface ThreadMessage {
  id: string;
  /** Null for a number that isn't on the roster. */
  senderName: string | null;
  from: string;
  body: string;
  receivedAt: Date;
  tag: ThreadTag;
}

export interface DemoText {
  /** A player's id, or UNKNOWN_SENDER. */
  senderId: string;
  body: string;
}

/** Waits between texts of the replay, so the dashboard visibly fills in. */
export interface DemoPhoneConfig {
  replayGapMs: number;
}

export const DEMO_PHONE_CONFIG_TOKEN = "DemoPhoneConfig";

/**
 * The demo phone beside game day. Every text it sends is signed with the
 * team's webhook secret and delivered to the team's webhook, so it takes the
 * same path as a provider's; the secret never leaves the API.
 */
export interface DemoPhoneService {
  /** The team line's thread, oldest first, as stored, with what code did with each. */
  listThread(teamId: string): Promise<ThreadMessage[]>;
  send(teamId: string, text: DemoText): Promise<void>;
  /** Sends the sample group chat in order; needs the sample team and schedule. */
  playGroupChat(teamId: string): Promise<void>;
  /** Clears the team's messages (and so its review queue) and availability. */
  reset(teamId: string): Promise<void>;
}
