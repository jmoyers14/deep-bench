import { Types } from "mongoose";
import { DuplicateKeyError } from "../data-access/errors.ts";
import type {
  Game,
  GameRecord,
  GameRepository,
} from "../data-access/repositories/GameRepository/GameRepository.ts";
import type {
  Player,
  PlayerRecord,
  PlayerRepository,
} from "../data-access/repositories/PlayerRepository/PlayerRepository.ts";
import type {
  Team,
  TeamChanges,
  TeamRecord,
  TeamRepository,
} from "../data-access/repositories/TeamRepository/TeamRepository.ts";

/**
 * In-memory repositories for service tests. They filter by `teamId` and
 * enforce the same unique keys as the Mongo implementations, so a test
 * exercises the same contract.
 */
const newId = () => new Types.ObjectId().toHexString();

export class FakeTeamRepository implements TeamRepository {
  readonly teams: Team[] = [];

  async findByOwner(ownerUserId: string) {
    return this.teams.find((team) => team.ownerUserId === ownerUserId) ?? null;
  }

  async findById(teamId: string) {
    return this.teams.find((team) => team.id === teamId) ?? null;
  }

  async create(record: TeamRecord) {
    if (await this.findByOwner(record.ownerUserId)) {
      throw new DuplicateKeyError();
    }
    const team = { id: newId(), ...record };
    this.teams.push(team);
    return team;
  }

  async update(teamId: string, changes: TeamChanges) {
    const team = await this.findById(teamId);
    if (!team) {
      return null;
    }
    Object.assign(team, changes);
    return team;
  }
}

export class FakePlayerRepository implements PlayerRepository {
  readonly players: Player[] = [];

  async list(teamId: string) {
    return this.players.filter((player) => player.teamId === teamId);
  }

  async create(teamId: string, record: PlayerRecord) {
    const roster = await this.list(teamId);
    if (
      record.phone &&
      roster.some((player) => player.phone === record.phone)
    ) {
      throw new DuplicateKeyError();
    }
    const player = { id: newId(), teamId, ...record };
    this.players.push(player);
    return player;
  }

  async createMany(teamId: string, records: PlayerRecord[]) {
    return Promise.all(records.map((record) => this.create(teamId, record)));
  }

  async remove(teamId: string, playerId: string) {
    const index = this.players.findIndex(
      (player) => player.teamId === teamId && player.id === playerId,
    );
    if (index === -1) {
      return false;
    }
    this.players.splice(index, 1);
    return true;
  }
}

export class FakeGameRepository implements GameRepository {
  readonly games: Game[] = [];

  async list(teamId: string) {
    return this.games
      .filter((game) => game.teamId === teamId)
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async create(teamId: string, record: GameRecord) {
    const games = await this.list(teamId);
    if (
      games.some(
        (game) => game.startsAt.getTime() === record.startsAt.getTime(),
      )
    ) {
      throw new DuplicateKeyError();
    }
    const game = { id: newId(), teamId, ...record };
    this.games.push(game);
    return game;
  }

  async createMany(teamId: string, records: GameRecord[]) {
    return Promise.all(records.map((record) => this.create(teamId, record)));
  }

  async remove(teamId: string, gameId: string) {
    const index = this.games.findIndex(
      (game) => game.teamId === teamId && game.id === gameId,
    );
    if (index === -1) {
      return false;
    }
    this.games.splice(index, 1);
    return true;
  }
}
