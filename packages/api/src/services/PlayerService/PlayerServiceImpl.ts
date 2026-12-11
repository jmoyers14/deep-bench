import { inject, injectable } from "tsyringe";
import { DuplicateKeyError } from "../../data-access/errors.ts";
import type { PlayerRepository } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import { PLAYER_REPOSITORY_TOKEN } from "../../data-access/tokens.ts";
import { missingSamplePlayers } from "../../sample/sampleTeam.ts";
import { ServiceError } from "../errors.ts";
import type {
  Player,
  PlayerDraft,
  PlayerService,
  Roster,
} from "./PlayerService.ts";

const NORTH_AMERICA_DIGITS = 10;

@injectable()
export class PlayerServiceImpl implements PlayerService {
  constructor(
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
  ) {}

  async list(teamId: string): Promise<Roster> {
    const players = await this.playerRepository.list(teamId);
    return {
      players,
      isSampleLoaded: missingSamplePlayers(players).length === 0,
    };
  }

  async create(teamId: string, draft: PlayerDraft): Promise<Player> {
    const name = draft.name.trim();
    if (name === "") {
      throw new ServiceError("BAD_REQUEST", "Enter the teammate's name.");
    }
    const phone = this.normalizePhone(draft.phone);
    try {
      return await this.playerRepository.create(teamId, {
        name,
        nicknames: [],
        position: draft.position,
        phone,
      });
    } catch (error) {
      if (error instanceof DuplicateKeyError) {
        throw await this.phoneTakenError(teamId, phone);
      }
      throw error;
    }
  }

  async remove(teamId: string, playerId: string): Promise<void> {
    const isRemoved = await this.playerRepository.remove(teamId, playerId);
    if (!isRemoved) {
      throw new ServiceError("NOT_FOUND", "Player not found.");
    }
  }

  // Texts arrive from E.164 numbers, so the roster stores E.164. A bare
  // 10-digit number is taken as North American, the league's home.
  private normalizePhone(phone: string | null): string | null {
    const typed = phone?.trim() ?? "";
    if (typed === "") {
      return null;
    }
    const digits = typed.replace(/\D/g, "");
    if (typed.startsWith("+") && digits.length >= 8 && digits.length <= 15) {
      return `+${digits}`;
    }
    if (digits.length === NORTH_AMERICA_DIGITS) {
      return `+1${digits}`;
    }
    if (digits.length === NORTH_AMERICA_DIGITS + 1 && digits.startsWith("1")) {
      return `+${digits}`;
    }
    throw new ServiceError(
      "BAD_REQUEST",
      "Enter a 10-digit phone number, like (760) 555-0100.",
    );
  }

  // The unique index already refused the write; naming the teammate who has
  // the number tells the captain what to fix.
  private async phoneTakenError(
    teamId: string,
    phone: string | null,
  ): Promise<ServiceError> {
    const players = await this.playerRepository.list(teamId);
    const owner = players.find((player) => player.phone === phone);
    const who = owner?.name ?? "Someone on the roster";
    return new ServiceError(
      "CONFLICT",
      `${who} already texts from that number.`,
    );
  }
}
