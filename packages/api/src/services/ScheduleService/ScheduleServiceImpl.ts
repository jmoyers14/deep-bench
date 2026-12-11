import { inject, injectable } from "tsyringe";
import { DuplicateKeyError } from "../../data-access/errors.ts";
import type {
  Game,
  GameRecord,
  GameRepository,
} from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type { TeamRepository } from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  GAME_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import { buildSampleSchedule } from "../../sample/sampleSchedule.ts";
import { CLOCK_TOKEN, type Clock } from "../../time/Clock.ts";
import { instantAt } from "../../time/zonedTime.ts";
import { ServiceError } from "../errors.ts";
import { fetchTeam } from "../fetchTeam.ts";
import type {
  GameDraft,
  ScheduleService,
  Schedule,
} from "./ScheduleService.ts";

@injectable()
export class ScheduleServiceImpl implements ScheduleService {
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

  async addGame(teamId: string, draft: GameDraft): Promise<Game> {
    const opponent = draft.opponent.trim();
    if (opponent === "") {
      throw new ServiceError("BAD_REQUEST", "Enter the opponent.");
    }
    const team = await fetchTeam(this.teamRepository, teamId);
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

  async removeGame(teamId: string, gameId: string): Promise<void> {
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

  // A team plays one game at a time, so a sample game whose start time is
  // already taken (by it or by a hand-added game) counts as present.
  private async fetchGamesAndMissingSample(
    teamId: string,
  ): Promise<{ games: Game[]; missingSample: GameRecord[] }> {
    const [team, games] = await Promise.all([
      fetchTeam(this.teamRepository, teamId),
      this.gameRepository.list(teamId),
    ]);
    const taken = new Set(games.map((game) => game.startsAt.getTime()));
    const sample = buildSampleSchedule(this.clock.now(), team.timeZone);
    const missingSample = sample.filter(
      (game) => !taken.has(game.startsAt.getTime()),
    );
    return { games, missingSample };
  }
}
