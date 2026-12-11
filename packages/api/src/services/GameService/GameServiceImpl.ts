import { inject, injectable } from "tsyringe";
import type {
  Game,
  GameRecord,
  GameRepository,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type {
  Team,
  TeamRepository,
} from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  GAME_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import { buildSampleSchedule } from "../../sample/sampleSchedule.ts";
import { CLOCK_TOKEN, type Clock } from "../../time/Clock.ts";
import { instantAt } from "../../time/zonedTime.ts";
import { ServiceError } from "../errors.ts";
import type { GameDraft, GameService, Schedule } from "./GameService.ts";

@injectable()
export class GameServiceImpl implements GameService {
  constructor(
    @inject(GAME_REPOSITORY_TOKEN)
    private readonly gameRepository: GameRepository,
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(CLOCK_TOKEN)
    private readonly clock: Clock,
  ) {}

  async list(teamId: string): Promise<Schedule> {
    const team = await this.fetchTeam(teamId);
    const games = await this.gameRepository.list(teamId);
    const sample = buildSampleSchedule(this.clock.now(), team.timeZone);
    const isSampleLoaded = this.missingFrom(games, sample).length === 0;
    return { games, isSampleLoaded };
  }

  async create(teamId: string, draft: GameDraft): Promise<Game> {
    const opponent = draft.opponent.trim();
    if (opponent === "") {
      throw new ServiceError("BAD_REQUEST", "Enter the opponent.");
    }
    const team = await this.fetchTeam(teamId);
    const startsAt = instantAt(draft.date, draft.time, team.timeZone);
    const games = await this.gameRepository.list(teamId);
    if (games.some((game) => game.startsAt.getTime() === startsAt.getTime())) {
      throw new ServiceError(
        "CONFLICT",
        "There's already a game at that date and time.",
      );
    }
    const rink = draft.rink?.trim() ?? "";
    return this.gameRepository.create(teamId, { startsAt, opponent, rink });
  }

  async createMany(teamId: string, drafts: GameDraft[]): Promise<Game[]> {
    const team = await this.fetchTeam(teamId);
    const games = await this.gameRepository.list(teamId);
    const records = drafts
      .filter((draft) => draft.opponent.trim() !== "")
      .map((draft) => ({
        startsAt: instantAt(draft.date, draft.time, team.timeZone),
        opponent: draft.opponent.trim(),
        rink: draft.rink?.trim() ?? "",
      }));
    const missing = this.missingFrom(games, records);
    if (missing.length === 0) {
      return [];
    }
    return this.gameRepository.createMany(teamId, missing);
  }

  async remove(teamId: string, gameId: string): Promise<void> {
    const isRemoved = await this.gameRepository.remove(teamId, gameId);
    if (!isRemoved) {
      throw new ServiceError("NOT_FOUND", "Game not found.");
    }
  }

  async loadSample(teamId: string): Promise<void> {
    const team = await this.fetchTeam(teamId);
    const games = await this.gameRepository.list(teamId);
    const sample = buildSampleSchedule(this.clock.now(), team.timeZone);
    const missing = this.missingFrom(games, sample);
    if (missing.length === 0) {
      return;
    }
    await this.gameRepository.createMany(teamId, missing);
  }

  private async fetchTeam(teamId: string): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }

  // A team plays one game at a time, so a new game whose start time is
  // already taken (by a saved game or an earlier one in the list) counts as
  // present.
  private missingFrom(games: Game[], records: GameRecord[]): GameRecord[] {
    const taken = new Set(games.map((game) => game.startsAt.getTime()));
    return records.filter((record) => {
      const startsAt = record.startsAt.getTime();
      if (taken.has(startsAt)) {
        return false;
      }
      taken.add(startsAt);
      return true;
    });
  }
}
