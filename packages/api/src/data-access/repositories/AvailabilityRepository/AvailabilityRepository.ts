export type AvailabilityStatus = "in" | "out" | "maybe";
export type AvailabilitySource = "manual" | "sms" | "mcp";

export interface Availability {
  id: string;
  teamId: string;
  gameId: string;
  playerId: string;
  status: AvailabilityStatus;
  source: AvailabilitySource;
  /** The message the status came from, when there is one. */
  messageId: string | null;
  /** When the status was said; ordering compares this. */
  setAt: Date;
}

export type AvailabilityRecord = Omit<Availability, "id" | "teamId">;

/** Persistence for availability. Every method takes `teamId` first and filters by it. */
export interface AvailabilityRepository {
  /**
   * Writes the player's status for the game unless the stored one has a later
   * `setAt`, in one atomic step so two deliveries can't interleave. Returns
   * whether it was written.
   */
  saveUnlessNewer(teamId: string, record: AvailabilityRecord): Promise<boolean>;
  listForTeam(teamId: string): Promise<Availability[]>;
  removeAllForTeam(teamId: string): Promise<void>;
  /**
   * Deletes the player's status for the game (back to no response) unless the
   * stored one has a later `setAt`. Returns false only when a newer one was kept.
   */
  clearUnlessNewer(
    teamId: string,
    key: { gameId: string; playerId: string; setAt: Date },
  ): Promise<boolean>;
}
