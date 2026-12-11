export interface Team {
  id: string;
  ownerUserId: string;
  name: string;
  timeZone: string;
  webhookSecret: string;
}

export type TeamRecord = Omit<Team, "id">;

export interface TeamChanges {
  name?: string;
  timeZone?: string;
}

/**
 * Persistence for teams. The team is the tenant, so methods key on `teamId`;
 * `findByOwner` is the one lookup that resolves a captain to their team.
 */
export interface TeamRepository {
  findByOwner(ownerUserId: string): Promise<Team | null>;
  findById(teamId: string): Promise<Team | null>;
  /** Throws DuplicateKeyError when the owner already has a team. */
  create(record: TeamRecord): Promise<Team>;
  update(teamId: string, changes: TeamChanges): Promise<Team | null>;
}
