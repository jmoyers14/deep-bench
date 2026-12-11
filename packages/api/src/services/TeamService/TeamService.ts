import type {
  Player,
  Position,
} from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type { TeamChanges } from "../../data-access/repositories/TeamRepository/TeamRepository.ts";

export type { Player, Position, TeamChanges };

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

export interface PlayerDraft {
  name: string;
  position: Position;
  /** As the captain typed it; stored as E.164. */
  phone: string | null;
}

export interface Roster {
  players: Player[];
  /** Every sample player is on the roster, so "Load sample team" has nothing to add. */
  isSampleLoaded: boolean;
}

/**
 * The captain's team and its roster: creating and naming the team, adding and
 * removing players, and loading the sample team. Roster methods take `teamId`
 * first.
 */
export interface TeamService {
  fetchByOwner(ownerUserId: string): Promise<Team | null>;
  /** Returns the captain's existing team if they already have one. */
  create(ownerUserId: string, draft: TeamDraft): Promise<Team>;
  update(teamId: string, changes: TeamChanges): Promise<Team>;
  fetchRoster(teamId: string): Promise<Roster>;
  addPlayer(teamId: string, draft: PlayerDraft): Promise<Player>;
  removePlayer(teamId: string, playerId: string): Promise<void>;
  /** Adds the sample players the roster is missing, and names an unnamed team. */
  loadSample(teamId: string): Promise<void>;
}
