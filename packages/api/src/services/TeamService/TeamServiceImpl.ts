import { randomBytes } from "node:crypto";
import { inject, injectable } from "tsyringe";
import { DuplicateKeyError } from "../../data-access/errors.ts";
import type { PlayerRepository } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type {
  Team as StoredTeam,
  TeamRepository,
} from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  PLAYER_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import {
  missingSamplePlayers,
  SAMPLE_TEAM_NAME,
} from "../../sample/sampleTeam.ts";
import { ServiceError } from "../errors.ts";
import type {
  Player,
  PlayerDraft,
  Roster,
  Team,
  TeamChanges,
  TeamDraft,
  TeamService,
} from "./TeamService.ts";

const WEBHOOK_SECRET_BYTES = 32;
const NORTH_AMERICA_DIGITS = 10;

const toTeam = ({ id, name, timeZone }: StoredTeam): Team => ({
  id,
  name,
  timeZone,
});

@injectable()
export class TeamServiceImpl implements TeamService {
  constructor(
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
  ) {}

  async fetchByOwner(ownerUserId: string): Promise<Team | null> {
    const team = await this.teamRepository.findByOwner(ownerUserId);
    return team ? toTeam(team) : null;
  }

  async create(ownerUserId: string, draft: TeamDraft): Promise<Team> {
    // One team per captain, enforced by the unique index on the owner, so a
    // repeated create (a double click, a remount, two tabs) returns that team.
    try {
      const team = await this.teamRepository.create({
        ownerUserId,
        name: draft.name.trim(),
        timeZone: draft.timeZone,
        webhookSecret: randomBytes(WEBHOOK_SECRET_BYTES).toString("hex"),
      });
      return toTeam(team);
    } catch (error) {
      if (!(error instanceof DuplicateKeyError)) {
        throw error;
      }
      return this.fetchExisting(ownerUserId);
    }
  }

  async update(teamId: string, changes: TeamChanges): Promise<Team> {
    const trimmed =
      changes.name === undefined ? {} : { name: changes.name.trim() };
    const team = await this.teamRepository.update(teamId, {
      ...changes,
      ...trimmed,
    });
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return toTeam(team);
  }

  async fetchRoster(teamId: string): Promise<Roster> {
    const players = await this.playerRepository.list(teamId);
    return {
      players,
      isSampleLoaded: missingSamplePlayers(players).length === 0,
    };
  }

  async addPlayer(teamId: string, draft: PlayerDraft): Promise<Player> {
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

  async removePlayer(teamId: string, playerId: string): Promise<void> {
    const isRemoved = await this.playerRepository.remove(teamId, playerId);
    if (!isRemoved) {
      throw new ServiceError("NOT_FOUND", "Player not found.");
    }
  }

  async loadSample(teamId: string): Promise<void> {
    const [team, roster] = await Promise.all([
      this.fetchTeam(teamId),
      this.playerRepository.list(teamId),
    ]);
    const missing = missingSamplePlayers(roster);
    if (missing.length > 0) {
      await this.playerRepository.createMany(teamId, missing);
    }
    if (team.name === "") {
      await this.teamRepository.update(teamId, { name: SAMPLE_TEAM_NAME });
    }
  }

  private async fetchExisting(ownerUserId: string): Promise<Team> {
    const team = await this.teamRepository.findByOwner(ownerUserId);
    if (!team) {
      throw new ServiceError("CONFLICT", "Couldn't create the team.");
    }
    return toTeam(team);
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

  private async fetchTeam(teamId: string): Promise<StoredTeam> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }
}
