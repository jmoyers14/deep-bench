export interface Game {
  id: string;
  teamId: string;
  startsAt: Date;
  opponent: string;
  rink: string;
}

export type GameRecord = Omit<Game, "id" | "teamId">;

/** Persistence for the schedule. Every method takes `teamId` first and filters by it. */
export interface GameRepository {
  /** Soonest first. */
  list(teamId: string): Promise<Game[]>;
  findById(teamId: string, gameId: string): Promise<Game | null>;
  /** Throws DuplicateKeyError when the team already has a game at that instant. */
  create(teamId: string, record: GameRecord): Promise<Game>;
  createMany(teamId: string, records: GameRecord[]): Promise<Game[]>;
  /** Returns false when the team has no such game. */
  remove(teamId: string, gameId: string): Promise<boolean>;
}
