import type {
  AvailabilitySource,
  AvailabilityStatus,
} from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";

export type { AvailabilitySource, AvailabilityStatus };

/**
 * A player's new status for a game; null clears it back to no response.
 * A text carries its message and when it arrived (`setAt`), which is what
 * ordering compares; a captain's or Claude's change counts from now.
 */
export type AvailabilityChange = {
  gameId: string;
  playerId: string;
  status: AvailabilityStatus | null;
} & (
  | { source: "sms"; messageId: string; setAt: Date }
  | { source: "manual" | "mcp"; messageId?: string; setAt?: Date }
);

/** Players' statuses for games. Every method takes `teamId` first. */
export interface AvailabilityService {
  /**
   * Sets or clears the player's status for the game, unless the one on record
   * was set later. Returns whether the change was applied.
   */
  set(teamId: string, change: AvailabilityChange): Promise<boolean>;
}
