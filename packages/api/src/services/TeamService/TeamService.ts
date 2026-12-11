import type {
  Team,
  TeamChanges,
} from "../../data-access/repositories/TeamRepository/TeamRepository.ts";

export type { Team, TeamChanges };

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
