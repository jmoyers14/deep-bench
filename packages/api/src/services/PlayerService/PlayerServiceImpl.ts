import { inject, injectable } from "tsyringe";
import type { PlayerRepository } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import { PLAYER_REPOSITORY_TOKEN } from "../../data-access/tokens.ts";
import { SAMPLE_PLAYERS } from "../../sample/sampleTeam.ts";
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
    const phones = new Set(players.map((player) => player.phone));
    const isSampleLoaded = SAMPLE_PLAYERS.every((player) =>
      phones.has(player.phone),
    );
    return { players, isSampleLoaded };
  }

  async create(teamId: string, draft: PlayerDraft): Promise<Player> {
    const name = draft.name.trim();
    if (name === "") {
      throw new ServiceError("BAD_REQUEST", "Enter the teammate's name.");
    }
    const phone = this.normalizePhone(draft.phone);
    await this.assertPhoneIsFree(teamId, phone);
    return this.playerRepository.create(teamId, {
      name,
      nicknames: [],
      position: draft.position,
      phone,
    });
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

  private async assertPhoneIsFree(
    teamId: string,
    phone: string | null,
  ): Promise<void> {
    if (phone === null) {
      return;
    }
    const players = await this.playerRepository.list(teamId);
    const owner = players.find((player) => player.phone === phone);
    if (owner) {
      throw new ServiceError(
        "CONFLICT",
        `${owner.name} already texts from that number.`,
      );
    }
  }
}
