import type { Types } from "mongoose";
import { injectable } from "tsyringe";
import { rethrowDuplicateKey } from "../../errors.ts";
import { isObjectId, toId } from "../../ids.ts";
import { GameModel } from "../../models/Game.ts";
import type {
  Game,
  GameRecord,
  GameRepository,
  GameResult,
} from "./GameRepository.ts";

type GameResultDoc = Omit<GameResult, "messageId"> & {
  messageId: Types.ObjectId | null;
};

type GameDoc = Omit<GameRecord, "result"> & {
  _id: Types.ObjectId;
  teamId: Types.ObjectId;
  result?: GameResultDoc | null;
};

const toGameResult = (doc: GameResultDoc): GameResult => ({
  outcome: doc.outcome,
  ourScore: doc.ourScore,
  theirScore: doc.theirScore,
  source: doc.source,
  messageId: doc.messageId ? toId(doc.messageId) : null,
});

const toGame = (doc: GameDoc): Game => ({
  id: toId(doc._id),
  teamId: toId(doc.teamId),
  startsAt: doc.startsAt,
  opponent: doc.opponent,
  rink: doc.rink,
  result: doc.result ? toGameResult(doc.result) : null,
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
    const doc = await new GameModel({ teamId, ...record })
      .save()
      .catch(rethrowDuplicateKey);
    return toGame(doc.toObject() as GameDoc);
  }

  async createMany(teamId: string, records: GameRecord[]): Promise<Game[]> {
    const docs = await GameModel.insertMany(
      records.map((record) => ({ teamId, ...record })),
    );
    return docs.map((doc) => toGame(doc.toObject() as GameDoc));
  }

  async setResult(
    teamId: string,
    gameId: string,
    result: GameResult | null,
  ): Promise<boolean> {
    if (!isObjectId(gameId)) {
      return false;
    }
    const update = await GameModel.updateOne(
      { _id: gameId, teamId },
      { $set: { result } },
    );
    return update.matchedCount === 1;
  }

  async fillInResult(
    teamId: string,
    gameId: string,
    result: GameResult,
  ): Promise<boolean> {
    if (!isObjectId(gameId)) {
      return false;
    }
    const isMissingThisScore = {
      "result.outcome": result.outcome,
      "result.ourScore": null,
    };
    const update = await GameModel.updateOne(
      {
        _id: gameId,
        teamId,
        // `result: null` also matches games saved before results existed.
        $or:
          result.ourScore === null
            ? [{ result: null }]
            : [{ result: null }, isMissingThisScore],
      },
      { $set: { result } },
    );
    return update.matchedCount === 1;
  }

  async clearResultsFromTexts(teamId: string): Promise<void> {
    await GameModel.updateMany(
      { teamId, "result.source": "sms" },
      { $set: { result: null } },
    );
  }

  async remove(teamId: string, gameId: string): Promise<boolean> {
    if (!isObjectId(gameId)) {
      return false;
    }
    const result = await GameModel.deleteOne({ _id: gameId, teamId });
    return result.deletedCount === 1;
  }
}
