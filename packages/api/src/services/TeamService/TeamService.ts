import type { TeamChanges } from "../../data-access/repositories/TeamRepository/TeamRepository.ts";

export type { TeamChanges };

/**
 * The team as every edge sees it. The webhook secret is left out on purpose:
 * only the services that verify signatures read it, from the repository.
 */
export interface Team {
  id: string;
  name: string;
  timeZone: string;
}

export interface TeamDraft {
  name: string;
  timeZone: string;
}

/** The captain's team: creating it, renaming it, and loading the sample team into it. */
export interface TeamService {
  fetchByOwner(ownerUserId: string): Promise<Team | null>;
  /** Returns the captain's existing team if they already have one. */
  create(ownerUserId: string, draft: TeamDraft): Promise<Team>;
  update(teamId: string, changes: TeamChanges): Promise<Team>;
  /** Adds the sample players the roster is missing, and names an unnamed team. */
  loadSample(teamId: string): Promise<void>;
}
