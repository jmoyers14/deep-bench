import { randomBytes } from "node:crypto";
import { inject, injectable } from "tsyringe";
import type { PlayerRepository } from "../../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type { TeamRepository } from "../../data-access/repositories/TeamRepository/TeamRepository.ts";
import {
  PLAYER_REPOSITORY_TOKEN,
  TEAM_REPOSITORY_TOKEN,
} from "../../data-access/tokens.ts";
import { SAMPLE_PLAYERS, SAMPLE_TEAM_NAME } from "../../sample/sampleTeam.ts";
import { ServiceError } from "../errors.ts";
import type {
  Team,
  TeamChanges,
  TeamDraft,
  TeamService,
} from "./TeamService.ts";

const WEBHOOK_SECRET_BYTES = 32;

@injectable()
export class TeamServiceImpl implements TeamService {
  constructor(
    @inject(TEAM_REPOSITORY_TOKEN)
    private readonly teamRepository: TeamRepository,
    @inject(PLAYER_REPOSITORY_TOKEN)
    private readonly playerRepository: PlayerRepository,
  ) {}

  fetchByOwner(ownerUserId: string): Promise<Team | null> {
    return this.teamRepository.findByOwner(ownerUserId);
  }

  async create(ownerUserId: string, draft: TeamDraft): Promise<Team> {
    // One team per captain; a repeated create (a double click, a remount) is harmless.
    const existing = await this.teamRepository.findByOwner(ownerUserId);
    if (existing) {
      return existing;
    }
    return this.teamRepository.create({
      ownerUserId,
      name: draft.name.trim(),
      timeZone: draft.timeZone,
      webhookSecret: randomBytes(WEBHOOK_SECRET_BYTES).toString("hex"),
    });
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
    return team;
  }

  async loadSample(teamId: string): Promise<void> {
    const team = await this.fetchTeam(teamId);
    await this.addMissingSamplePlayers(teamId);
    if (team.name === "") {
      await this.teamRepository.update(teamId, { name: SAMPLE_TEAM_NAME });
    }
  }

  private async fetchTeam(teamId: string): Promise<Team> {
    const team = await this.teamRepository.findById(teamId);
    if (!team) {
      throw new ServiceError("NOT_FOUND", "Team not found.");
    }
    return team;
  }

  // A sample player is "already there" when someone on the roster texts from
  // their number: the phone is what identifies a player.
  private async addMissingSamplePlayers(teamId: string): Promise<void> {
    const roster = await this.playerRepository.list(teamId);
    const phones = new Set(roster.map((player) => player.phone));
    const missing = SAMPLE_PLAYERS.filter(
      (player) => !phones.has(player.phone),
    );
    if (missing.length === 0) {
      return;
    }
    await this.playerRepository.createMany(teamId, missing);
  }
}
