import type { Types } from "mongoose";
import { injectable } from "tsyringe";
import { rethrowDuplicateKey } from "../../errors.ts";
import { isObjectId, toId } from "../../ids.ts";
import { PlayerModel } from "../../models/Player.ts";
import type {
  Player,
  PlayerRecord,
  PlayerRepository,
} from "./PlayerRepository.ts";

type PlayerDoc = PlayerRecord & { _id: Types.ObjectId; teamId: Types.ObjectId };

const toPlayer = (doc: PlayerDoc): Player => ({
  id: toId(doc._id),
  teamId: toId(doc.teamId),
  name: doc.name,
  nicknames: doc.nicknames,
  phone: doc.phone,
  position: doc.position,
});

@injectable()
export class PlayerRepositoryImpl implements PlayerRepository {
  async list(teamId: string): Promise<Player[]> {
    const docs = await PlayerModel.find({ teamId })
      .sort({ createdAt: 1, _id: 1 })
      .lean<PlayerDoc[]>();
    return docs.map(toPlayer);
  }

  async findById(teamId: string, playerId: string): Promise<Player | null> {
    if (!isObjectId(playerId)) {
      return null;
    }
    const doc = await PlayerModel.findOne({
      _id: playerId,
      teamId,
    }).lean<PlayerDoc | null>();
    return doc ? toPlayer(doc) : null;
  }

  async findByPhone(teamId: string, phone: string): Promise<Player | null> {
    const doc = await PlayerModel.findOne({
      teamId,
      phone,
    }).lean<PlayerDoc | null>();
    return doc ? toPlayer(doc) : null;
  }

  async create(teamId: string, record: PlayerRecord): Promise<Player> {
    const doc = await PlayerModel.create({ teamId, ...record }).catch(
      rethrowDuplicateKey,
    );
    return toPlayer(doc.toObject() as PlayerDoc);
  }

  async createMany(teamId: string, records: PlayerRecord[]): Promise<Player[]> {
    const docs = await PlayerModel.insertMany(
      records.map((record) => ({ teamId, ...record })),
    );
    return docs.map((doc) => toPlayer(doc.toObject() as PlayerDoc));
  }

  async remove(teamId: string, playerId: string): Promise<boolean> {
    if (!isObjectId(playerId)) {
      return false;
    }
    const result = await PlayerModel.deleteOne({ _id: playerId, teamId });
    return result.deletedCount === 1;
  }
}
