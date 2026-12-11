export const POSITIONS = ["F", "D", "G"] as const;

export type Position = (typeof POSITIONS)[number];

export interface Player {
  id: string;
  teamId: string;
  name: string;
  nicknames: string[];
  /** E.164, or null when the captain hasn't entered a number yet. */
  phone: string | null;
  position: Position;
}

export type PlayerRecord = Omit<Player, "id" | "teamId">;

/** Persistence for the roster. Every method takes `teamId` first and filters by it. */
export interface PlayerRepository {
  list(teamId: string): Promise<Player[]>;
  findById(teamId: string, playerId: string): Promise<Player | null>;
  /** `phone` is E.164. */
  findByPhone(teamId: string, phone: string): Promise<Player | null>;
  /** Throws DuplicateKeyError when a teammate already has that phone. */
  create(teamId: string, record: PlayerRecord): Promise<Player>;
  createMany(teamId: string, records: PlayerRecord[]): Promise<Player[]>;
  /** Returns false when the team has no such player. */
  remove(teamId: string, playerId: string): Promise<boolean>;
}
