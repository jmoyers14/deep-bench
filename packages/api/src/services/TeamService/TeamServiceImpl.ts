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
import { fetchTeam } from "../fetchTeam.ts";
import type {
  Team,
  TeamChanges,
  TeamDraft,
  TeamService,
} from "./TeamService.ts";

const WEBHOOK_SECRET_BYTES = 32;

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

  async loadSample(teamId: string): Promise<void> {
    const [team, roster] = await Promise.all([
      fetchTeam(this.teamRepository, teamId),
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
}
