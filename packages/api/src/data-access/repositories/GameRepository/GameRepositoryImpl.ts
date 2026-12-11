import type { Types } from "mongoose";
import { injectable } from "tsyringe";
import { rethrowDuplicateKey } from "../../errors.ts";
import { isObjectId, toId } from "../../ids.ts";
import { GameModel } from "../../models/Game.ts";
import type { Game, GameRecord, GameRepository } from "./GameRepository.ts";

type GameDoc = GameRecord & { _id: Types.ObjectId; teamId: Types.ObjectId };

const toGame = (doc: GameDoc): Game => ({
  id: toId(doc._id),
  teamId: toId(doc.teamId),
  startsAt: doc.startsAt,
  opponent: doc.opponent,
  rink: doc.rink,
});

@injectable()
export class GameRepositoryImpl implements GameRepository {
  async list(teamId: string): Promise<Game[]> {
    const docs = await GameModel.find({ teamId })
      .sort({ startsAt: 1 })
      .lean<GameDoc[]>();
    return docs.map(toGame);
  }

  async findById(teamId: string, gameId: string): Promise<Game | null> {
    if (!isObjectId(gameId)) {
      return null;
    }
    const doc = await GameModel.findOne({
      _id: gameId,
      teamId,
    }).lean<GameDoc | null>();
    return doc ? toGame(doc) : null;
  }

  async create(teamId: string, record: GameRecord): Promise<Game> {
    const doc = await GameModel.create({ teamId, ...record }).catch(
      rethrowDuplicateKey,
    );
    return toGame(doc.toObject() as GameDoc);
  }

  async createMany(teamId: string, records: GameRecord[]): Promise<Game[]> {
    const docs = await GameModel.insertMany(
      records.map((record) => ({ teamId, ...record })),
    );
    return docs.map((doc) => toGame(doc.toObject() as GameDoc));
  }

  async remove(teamId: string, gameId: string): Promise<boolean> {
    if (!isObjectId(gameId)) {
      return false;
    }
    const result = await GameModel.deleteOne({ _id: gameId, teamId });
    return result.deletedCount === 1;
  }
}
