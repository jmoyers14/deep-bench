import type { Types } from "mongoose";
import { injectable } from "tsyringe";
import { rethrowDuplicateKey } from "../../errors.ts";
import { isObjectId, toId } from "../../ids.ts";
import { TeamModel } from "../../models/Team.ts";
import type {
  Team,
  TeamChanges,
  TeamRecord,
  TeamRepository,
} from "./TeamRepository.ts";

type TeamDoc = TeamRecord & { _id: Types.ObjectId };

const toTeam = ({
  _id,
  ownerUserId,
  name,
  timeZone,
  webhookSecret,
}: TeamDoc): Team => ({
  id: toId(_id),
  ownerUserId,
  name,
  timeZone,
  webhookSecret,
});

@injectable()
export class TeamRepositoryImpl implements TeamRepository {
  async findByOwner(ownerUserId: string): Promise<Team | null> {
    const doc = await TeamModel.findOne({ ownerUserId }).lean<TeamDoc | null>();
    return doc ? toTeam(doc) : null;
  }

  async findById(teamId: string): Promise<Team | null> {
    if (!isObjectId(teamId)) {
      return null;
    }
    const doc = await TeamModel.findById(teamId).lean<TeamDoc | null>();
    return doc ? toTeam(doc) : null;
  }

  async create(record: TeamRecord): Promise<Team> {
    const doc = await TeamModel.create(record).catch(rethrowDuplicateKey);
    return toTeam(doc.toObject() as TeamDoc);
  }

  async update(teamId: string, changes: TeamChanges): Promise<Team | null> {
    if (!isObjectId(teamId)) {
      return null;
    }
    const doc = await TeamModel.findByIdAndUpdate(teamId, changes, {
      returnDocument: "after",
    }).lean<TeamDoc | null>();
    return doc ? toTeam(doc) : null;
  }
}
