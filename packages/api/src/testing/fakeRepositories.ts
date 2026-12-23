import { Types } from "mongoose";
import { DuplicateKeyError } from "../data-access/errors.ts";
import type {
  Availability,
  AvailabilityRecord,
  AvailabilityRepository,
} from "../data-access/repositories/AvailabilityRepository/AvailabilityRepository.ts";
import type {
  Message,
  MessageChanges,
  MessageRecord,
  MessageRepository,
} from "../data-access/repositories/MessageRepository/MessageRepository.ts";
import type {
  Game,
  GameRecord,
  GameRepository,
  GameResult,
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

  async findById(teamId: string, playerId: string) {
    const roster = await this.list(teamId);
    return roster.find((player) => player.id === playerId) ?? null;
  }

  async findByPhone(teamId: string, phone: string) {
    const roster = await this.list(teamId);
    return roster.find((player) => player.phone === phone) ?? null;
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
      .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
      .map((game) => ({ ...game }));
  }

  async findById(teamId: string, gameId: string) {
    const games = await this.list(teamId);
    return games.find((game) => game.id === gameId) ?? null;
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
    const game = {
      id: newId(),
      teamId,
      ...record,
      result: record.result ?? null,
    };
    this.games.push(game);
    return { ...game };
  }

  async createMany(teamId: string, records: GameRecord[]) {
    return Promise.all(records.map((record) => this.create(teamId, record)));
  }

  async setResult(teamId: string, gameId: string, result: GameResult | null) {
    const game = this.stored(teamId, gameId);
    if (!game) {
      return false;
    }
    game.result = result;
    return true;
  }

  async fillInResult(teamId: string, gameId: string, result: GameResult) {
    const game = this.stored(teamId, gameId);
    if (!game) {
      return false;
    }
    const saved = game.result;
    const isMissingThisScore =
      saved?.outcome === result.outcome &&
      saved.ourScore === null &&
      result.ourScore !== null;
    if (saved && !isMissingThisScore) {
      return false;
    }
    game.result = result;
    return true;
  }

  async clearResultsFromTexts(teamId: string) {
    for (const game of this.games) {
      if (game.teamId === teamId && game.result?.source === "sms") {
        game.result = null;
      }
    }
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

  private stored(teamId: string, gameId: string) {
    return this.games.find(
      (game) => game.teamId === teamId && game.id === gameId,
    );
  }
}

export class FakeMessageRepository implements MessageRepository {
  readonly messages: Message[] = [];

  async createOnce(teamId: string, record: MessageRecord) {
    // Unique per team, like the Mongo index on (teamId, providerMessageId).
    if (
      this.messages.some(
        (message) =>
          message.teamId === teamId &&
          message.providerMessageId === record.providerMessageId,
      )
    ) {
      return null;
    }
    const message = { id: newId(), teamId, ...record };
    this.messages.push(message);
    return { ...message };
  }

  async findById(teamId: string, messageId: string) {
    const message = this.messages.find(
      (candidate) => candidate.teamId === teamId && candidate.id === messageId,
    );
    return message ? { ...message } : null;
  }

  async update(teamId: string, messageId: string, changes: MessageChanges) {
    const message = this.messages.find(
      (candidate) => candidate.teamId === teamId && candidate.id === messageId,
    );
    if (!message) {
      return null;
    }
    Object.assign(message, changes);
    return { ...message };
  }

  async listRecentFromPlayer(
    teamId: string,
    playerId: string,
    { before, limit }: { before: Date; limit: number },
  ) {
    return this.messages
      .filter(
        (message) =>
          message.teamId === teamId &&
          message.playerId === playerId &&
          message.receivedAt < before,
      )
      .sort((a, b) => b.receivedAt.getTime() - a.receivedAt.getTime())
      .slice(0, limit)
      .map((message) => ({ ...message }));
  }

  async listUnresolvedReview(teamId: string) {
    return this.messages
      .filter(
        (message) =>
          message.teamId === teamId &&
          message.outcome === "review" &&
          message.resolvedAt === null,
      )
      .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime())
      .map((message) => ({ ...message }));
  }

  async listForTeam(teamId: string) {
    return this.messages
      .filter((message) => message.teamId === teamId)
      .sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime())
      .map((message) => ({ ...message }));
  }

  async removeAllForTeam(teamId: string) {
    removeWhere(this.messages, (message) => message.teamId === teamId);
  }
}

export class FakeAvailabilityRepository implements AvailabilityRepository {
  readonly availabilities: Availability[] = [];

  async saveUnlessNewer(teamId: string, record: AvailabilityRecord) {
    const existing = this.availabilities.find(
      (row) => row.gameId === record.gameId && row.playerId === record.playerId,
    );
    if (!existing) {
      this.availabilities.push({ id: newId(), teamId, ...record });
      return true;
    }
    if (existing.setAt > record.setAt) {
      return false;
    }
    Object.assign(existing, record);
    return true;
  }

  async listForTeam(teamId: string) {
    return this.availabilities
      .filter((row) => row.teamId === teamId)
      .map((row) => ({ ...row }));
  }

  async removeAllForTeam(teamId: string) {
    removeWhere(this.availabilities, (row) => row.teamId === teamId);
  }

  async clearUnlessNewer(
    teamId: string,
    {
      gameId,
      playerId,
      setAt,
    }: { gameId: string; playerId: string; setAt: Date },
  ) {
    const index = this.availabilities.findIndex(
      (row) =>
        row.teamId === teamId &&
        row.gameId === gameId &&
        row.playerId === playerId,
    );
    if (index === -1) {
      return true;
    }
    if (this.availabilities[index].setAt > setAt) {
      return false;
    }
    this.availabilities.splice(index, 1);
    return true;
  }
}

// In place, because tests hold the arrays these fakes expose.
const removeWhere = <T>(rows: T[], matches: (row: T) => boolean) => {
  for (let index = rows.length - 1; index >= 0; index--) {
    if (matches(rows[index])) {
      rows.splice(index, 1);
    }
  }
};
