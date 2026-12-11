import { inject, injectable } from "tsyringe";
import { DuplicateKeyError } from "../../data-access/errors.ts";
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
import { calendarDateIn, instantAt } from "../../time/zonedTime.ts";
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
    const { games, missingSample } =
      await this.fetchGamesAndMissingSample(teamId);
    return { games, isSampleLoaded: missingSample.length === 0 };
  }

  async create(teamId: string, draft: GameDraft): Promise<Game> {
    const opponent = draft.opponent.trim();
    if (opponent === "") {
      throw new ServiceError("BAD_REQUEST", "Enter the opponent.");
    }
    const team = await this.fetchTeam(teamId);
    const startsAt = instantAt(draft.date, draft.time, team.timeZone);
    try {
      return await this.gameRepository.create(teamId, {
        startsAt,
        opponent,
        rink: "",
      });
    } catch (error) {
      if (error instanceof DuplicateKeyError) {
        throw new ServiceError(
          "CONFLICT",
          "There's already a game at that date and time.",
        );
      }
      throw error;
    }
  }

  async remove(teamId: string, gameId: string): Promise<void> {
    const isRemoved = await this.gameRepository.remove(teamId, gameId);
    if (!isRemoved) {
      throw new ServiceError("NOT_FOUND", "Game not found.");
    }
  }

  async loadSample(teamId: string): Promise<void> {
    const { missingSample } = await this.fetchGamesAndMissingSample(teamId);
    if (missingSample.length === 0) {
      return;
    }
    await this.gameRepository.createMany(teamId, missingSample);
  }

  // A team plays at most one game a night, so a sample game counts as present
  // when the team already has a game that day. Matching the exact instant
  // instead would double-book every Monday once the sample's start shifts a
  // week (after game 1's 8:05 PM passes) and the slots no longer line up.
  private async fetchGamesAndMissingSample(
    teamId: string,
  ): Promise<{ games: Game[]; missingSample: GameRecord[] }> {
    const [team, games] = await Promise.all([
      this.fetchTeam(teamId),
      this.gameRepository.list(teamId),
    ]);
    const dayOf = (game: GameRecord) =>
      calendarDateIn(game.startsAt, team.timeZone);
    const gameDays = new Set(games.map(dayOf));
    const sample = buildSampleSchedule(this.clock.now(), team.timeZone);
    const missingSample = sample.filter((game) => !gameDays.has(dayOf(game)));
    return { games, missingSample };
  }

  private async fetchTeam(teamId: string): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }
}
