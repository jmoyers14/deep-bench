import type {
  Player,
  Position,
} from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";

export type { Player, Position };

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

/** The team's roster. Every method takes `teamId` first. */
export interface PlayerService {
  list(teamId: string): Promise<Roster>;
  create(teamId: string, draft: PlayerDraft): Promise<Player>;
  remove(teamId: string, playerId: string): Promise<void>;
}
