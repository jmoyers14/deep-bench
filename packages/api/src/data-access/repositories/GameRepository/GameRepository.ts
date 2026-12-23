export type GameOutcome = "win" | "loss" | "tie";

/** How a game ended, from our side. Both scores are null when none was given. */
export interface GameScoreline {
  outcome: GameOutcome;
  ourScore: number | null;
  theirScore: number | null;
}

export interface GameResult extends GameScoreline {
  /** "sms" when a text said exactly this; "manual" when the captain did. */
  source: "manual" | "sms";
  /** The text it came from, when there is one. */
  messageId: string | null;
}

export interface Game {
  id: string;
  teamId: string;
  startsAt: Date;
  opponent: string;
  rink: string;
  /** Null until someone says how it went. */
  result: GameResult | null;
}

/** A new game; one with no `result` hasn't got one yet. */
export type GameRecord = Omit<Game, "id" | "teamId" | "result"> & {
  result?: GameResult;
};

/** Persistence for the schedule. Every method takes `teamId` first and filters by it. */
export interface GameRepository {
  /** Soonest first. */
  list(teamId: string): Promise<Game[]>;
  findById(teamId: string, gameId: string): Promise<Game | null>;
  /** Throws DuplicateKeyError when the team already has a game at that instant. */
  create(teamId: string, record: GameRecord): Promise<Game>;
  createMany(teamId: string, records: GameRecord[]): Promise<Game[]>;
  /**
   * Writes the game's result over whatever is there; null clears it. Returns
   * false when the team has no such game.
   */
  setResult(
    teamId: string,
    gameId: string,
    result: GameResult | null,
  ): Promise<boolean>;
  /**
   * Writes the result only where it adds to what's saved: the game has none,
   * or has the same outcome with no score and this one brings the score. One
   * atomic step, so a different result can't be overwritten however two writes
   * interleave. Returns whether it was written.
   */
  fillInResult(
    teamId: string,
    gameId: string,
    result: GameResult,
  ): Promise<boolean>;
  /** Clears every result that came from a text; the captain's own stay. */
  clearResultsFromTexts(teamId: string): Promise<void>;
  /** Returns false when the team has no such game. */
  remove(teamId: string, gameId: string): Promise<boolean>;
}
