import { inject, injectable } from "tsyringe";
import type { AvailabilityRepository } from "../../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type { GameRepository } from "../../data-access/repositories/GameRepository/GameRepository.ts";
import type { PlayerRepository } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import {
  AVAILABILITY_REPOSITORY_TOKEN,
  GAME_REPOSITORY_TOKEN,
  PLAYER_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import { CLOCK_TOKEN, type Clock } from "../../time/Clock.ts";
import { ServiceError } from "../errors.ts";
import type {
  AvailabilityChange,
  AvailabilityService,
} from "./AvailabilityService.ts";

@injectable()
export class AvailabilityServiceImpl implements AvailabilityService {
  constructor(
    @inject(AVAILABILITY_REPOSITORY_TOKEN)
    private readonly availabilityRepository: AvailabilityRepository,
    @inject(GAME_REPOSITORY_TOKEN)
    private readonly gameRepository: GameRepository,
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
    @inject(CLOCK_TOKEN)
    private readonly clock: Clock,
  ) {}

  async set(teamId: string, change: AvailabilityChange): Promise<boolean> {
    await this.checkOnTeam(teamId, change);
    const { gameId, playerId, status, source } = change;
    // Every write is conditional on setAt, so a status is only ever replaced
    // by one said later, whatever its source.
    const setAt = change.setAt ?? this.clock.now();
    if (status === null) {
      return this.availabilityRepository.clearUnlessNewer(teamId, {
        gameId,
        playerId,
        setAt,
      });
    }
    return this.availabilityRepository.saveUnlessNewer(teamId, {
      gameId,
      playerId,
      status,
      source,
      messageId: change.messageId ?? null,
      setAt,
    });
  }

  private async checkOnTeam(
    teamId: string,
    { gameId, playerId }: AvailabilityChange,
  ): Promise<void> {
    const [game, player] = await Promise.all([
      this.gameRepository.findById(teamId, gameId),
      this.playerRepository.findById(teamId, playerId),
    ]);
    if (!game) {
      throw new ServiceError("NOT_FOUND", "Game not found.");
    }
    if (!player) {
      throw new ServiceError("NOT_FOUND", "Player not found.");
    }
  }
}
